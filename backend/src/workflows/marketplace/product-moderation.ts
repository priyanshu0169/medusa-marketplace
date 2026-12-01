import { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, MedusaError, Modules } from "@medusajs/framework/utils"
import { createStep, createWorkflow, StepResponse, transform, WorkflowResponse } from "@medusajs/framework/workflows-sdk"
import { updateProductsWorkflow } from "@medusajs/medusa/core-flows"
import { CATALOG_EXT_MODULE } from "../../modules/catalog-ext"
import { attributeValue, TypedAttributeValue } from "../../modules/catalog-ext/rules/attributes"
import {
  AdminDecision,
  decisionReasonError,
  ModerationAction,
  ModerationStatus,
  nextModerationState,
  productStatusFor,
} from "../../modules/catalog-ext/rules/moderation"
import { resolveCatalogExt } from "./catalog-taxonomy"
import { MarketplaceConflict } from "./business-verification"

/** Current catalog state of a product, in the shapes `changedModeratedFields` compares. */
export async function loadProductCatalogState(container: MedusaContainer, productId: string) {
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const catalogExt = resolveCatalogExt(container)
  const { data } = await query.graph({
    entity: "product",
    fields: ["id", "title", "status", "thumbnail", "images.url", "categories.id", "categories.handle", "brand.id", "brand.slug"],
    filters: { id: productId },
  })
  const product: any = data[0]
  if (!product) throw new MedusaError(MedusaError.Types.NOT_FOUND, `Product ${productId} not found`)
  const [values, [moderation]] = await Promise.all([
    catalogExt.listProductAttributeValues({ product_id: productId }),
    catalogExt.listProductModerations({ product_id: productId }),
  ])
  const definitions = values.length
    ? await catalogExt.listAttributeDefinitions({ id: values.map((v) => v.attribute_definition_id) })
    : []
  const keyById = new Map(definitions.map((d) => [d.id, d.key]))
  return {
    product,
    moderation: moderation ?? null,
    category: product.categories?.[0]?.handle ?? null,
    category_id: product.categories?.[0]?.id ?? null,
    brand: product.brand?.slug ?? null,
    brand_id: product.brand?.id ?? null,
    attributes: Object.fromEntries(values.map((v) => [keyById.get(v.attribute_definition_id) ?? v.attribute_definition_id, attributeValue(v)])),
    images: (product.images ?? []).map((i: any) => i.url),
  }
}

/** Points the product at one brand (or none). */
export async function setProductBrand(container: MedusaContainer, productId: string, current: string | null, next: string | null) {
  if (current === next) return
  const link = container.resolve(ContainerRegistrationKeys.LINK)
  if (current) await link.dismiss({ [Modules.PRODUCT]: { product_id: productId }, [CATALOG_EXT_MODULE]: { brand_id: current } })
  if (next) await link.create({ [Modules.PRODUCT]: { product_id: productId }, [CATALOG_EXT_MODULE]: { brand_id: next } })
}

/** Replaces all attribute values of a product. */
export async function replaceProductAttributes(container: MedusaContainer, productId: string, values: TypedAttributeValue[]) {
  const catalogExt = resolveCatalogExt(container)
  const old = await catalogExt.listProductAttributeValues({ product_id: productId })
  if (old.length) await catalogExt.deleteProductAttributeValues(old.map((v) => v.id))
  if (values.length) {
    await catalogExt.createProductAttributeValues(
      values.map((v) => ({
        product_id: productId,
        attribute_definition_id: v.attribute_definition_id,
        value_text: v.value_text,
        value_number: v.value_number,
        value_boolean: v.value_boolean,
      }))
    )
  }
}

type Transition = { product_id: string; status: ModerationStatus; reason?: string | null; reviewed_by?: string | null; submitted?: boolean; reviewed?: boolean }

/**
 * Applies moderation transitions and mirrors them on Medusa's product status, in one workflow: if the product
 * update fails, the moderation records are restored.
 */
const applyModerationStep = createStep(
  "apply-product-moderation",
  async (transitions: Transition[], { container }) => {
    const catalogExt = resolveCatalogExt(container)
    const records = await catalogExt.listProductModerations({ product_id: transitions.map((t) => t.product_id) })
    const byProduct = new Map(records.map((r) => [r.product_id, r]))
    const now = new Date()
    const previous = records.map((r) => ({
      id: r.id,
      status: r.status,
      reason: r.reason,
      submitted_at: r.submitted_at,
      reviewed_at: r.reviewed_at,
      reviewed_by: r.reviewed_by,
    }))
    for (const t of transitions) {
      const record = byProduct.get(t.product_id)
      const data = {
        status: t.status,
        ...(t.reason !== undefined ? { reason: t.reason } : {}),
        ...(t.reviewed_by !== undefined ? { reviewed_by: t.reviewed_by } : {}),
        ...(t.submitted ? { submitted_at: now } : {}),
        ...(t.reviewed ? { reviewed_at: now } : {}),
      }
      if (record) await catalogExt.updateProductModerations({ id: record.id, ...data })
      else await catalogExt.createProductModerations({ product_id: t.product_id, ...data })
    }
    return new StepResponse(transitions, { previous, created: transitions.filter((t) => !byProduct.has(t.product_id)).map((t) => t.product_id) })
  },
  async (comp, { container }) => {
    if (!comp) return
    const catalogExt = resolveCatalogExt(container)
    for (const p of comp.previous) await catalogExt.updateProductModerations(p as any)
    if (comp.created.length) {
      const created = await catalogExt.listProductModerations({ product_id: comp.created })
      if (created.length) await catalogExt.deleteProductModerations(created.map((c) => c.id))
    }
  }
)

export const applyModerationWorkflow = createWorkflow("apply-product-moderation", (transitions: Transition[]) => {
  const applied = applyModerationStep(transitions)
  const updates = transform({ applied }, ({ applied }) =>
    (applied as Transition[]).map((t) => ({ id: t.product_id, status: productStatusFor(t.status) as any }))
  )
  updateProductsWorkflow.runAsStep({ input: { products: updates } as any })
  return new WorkflowResponse(applied)
})

/** Moves products through `action`, refusing products whose current state doesn't allow it. */
export async function transitionProducts(
  container: MedusaContainer,
  productIds: string[],
  action: ModerationAction,
  extra: { reason?: string | null; reviewed_by?: string | null } = {}
) {
  if (!productIds.length) return []
  // Check-then-write under a lock per product: of two concurrent decisions on the same product, the second waits,
  // then sees the new state and fails with a conflict (409) instead of racing the first.
  const locking = container.resolve(Modules.LOCKING)
  return locking.execute(
    [...new Set(productIds)].sort().map((id) => `product-moderation:${id}`),
    () => transitionProductsLocked(container, productIds, action, extra),
    { timeout: 30 }
  )
}

async function transitionProductsLocked(
  container: MedusaContainer,
  productIds: string[],
  action: ModerationAction,
  extra: { reason?: string | null; reviewed_by?: string | null }
) {
  const catalogExt = resolveCatalogExt(container)
  const records = await catalogExt.listProductModerations({ product_id: productIds })
  const byProduct = new Map(records.map((r) => [r.product_id, r]))
  const transitions: Transition[] = []
  for (const id of productIds) {
    const current = (byProduct.get(id)?.status ?? "draft") as ModerationStatus
    const next = nextModerationState(current, action)
    if (!next.ok) throw new MarketplaceConflict(next.error, "moderation_state")
    if (next.status === current && action === "edit_moderated") continue
    transitions.push({
      product_id: id,
      status: next.status,
      submitted: action === "submit" || action === "edit_moderated",
      reviewed: ["approve", "reject", "request_changes"].includes(action),
      ...(["approve", "reject", "request_changes", "submit"].includes(action) ? { reason: extra.reason ?? null } : {}),
      ...(extra.reviewed_by !== undefined ? { reviewed_by: extra.reviewed_by } : {}),
    })
  }
  if (!transitions.length) return []
  const { result } = await applyModerationWorkflow(container).run({ input: transitions })
  return result
}

/** An admin decision on one pending product (reason rules included). */
export async function moderateProduct(
  container: MedusaContainer,
  productId: string,
  decision: AdminDecision,
  reason: string | undefined,
  reviewedBy: string | undefined
) {
  const reasonError = decisionReasonError(decision, reason)
  if (reasonError) throw new MedusaError(MedusaError.Types.INVALID_DATA, reasonError)
  const [record] = await resolveCatalogExt(container).listProductModerations({ product_id: productId })
  if (!record) throw new MedusaError(MedusaError.Types.NOT_FOUND, `Product ${productId} has no moderation record`)
  await transitionProducts(container, [productId], decision, { reason: reason?.trim() || null, reviewed_by: reviewedBy ?? null })
  const [updated] = await resolveCatalogExt(container).listProductModerations({ product_id: productId })
  return updated
}
