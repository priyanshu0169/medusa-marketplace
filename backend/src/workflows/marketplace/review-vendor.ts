import {
  createStep,
  createWorkflow,
  StepResponse,
  transform,
  when,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk"
import { ContainerRegistrationKeys, MedusaError, ProductStatus } from "@medusajs/framework/utils"
import { updateProductsWorkflow } from "@medusajs/medusa/core-flows"
import { resolveMarketplace } from "./utils"
import { resolveCatalogExt } from "./catalog-taxonomy"
import { loadCatalogContext } from "./catalog-context"
import { ensureVendorStockLocation } from "./vendor-stock-location"

export type ReviewVendorInput = {
  vendor_id: string
  decision: "approve" | "reject"
  note?: string
}

export const reviewVendorStep = createStep(
  "review-vendor",
  async (input: ReviewVendorInput, { container }) => {
    const marketplace = resolveMarketplace(container)
    const vendor = await marketplace.retrieveVendor(input.vendor_id)
    if (!["onboarding", "rejected"].includes(vendor.status)) {
      throw new MedusaError(MedusaError.Types.NOT_ALLOWED, `Vendor is ${vendor.status}; only applications can be reviewed`)
    }

    await marketplace.updateVendors({
      id: vendor.id,
      status: input.decision === "approve" ? "active" : "rejected",
      review_note: input.note?.trim() || null,
      reviewed_at: new Date(),
    })

    const query = container.resolve(ContainerRegistrationKeys.QUERY)
    const { data: offers } = await query.graph({
      entity: "vendor_offer",
      fields: ["product_variant.product_id"],
      filters: { vendor_id: vendor.id },
    })
    const productIds = [
      ...new Set((offers as any[]).map((o) => o.product_variant?.product_id).filter(Boolean)),
    ] as string[]

    return new StepResponse(
      { vendor_id: vendor.id, status: input.decision === "approve" ? "active" : "rejected", product_ids: productIds },
      { id: vendor.id, status: vendor.status, review_note: vendor.review_note, reviewed_at: vendor.reviewed_at }
    )
  },
  async (previous, { container }) => {
    if (previous) await resolveMarketplace(container).updateVendors(previous as any)
  }
)

/**
 * The vendor's products waiting for review: moderation status `pending`, or (data from before moderation) a draft
 * product without a moderation record. Marks them approved; compensation puts the records back.
 */
export const approvePendingVendorProductsStep = createStep(
  "approve-pending-vendor-products",
  async ({ product_ids }: { product_ids: string[] }, { container }) => {
    if (!product_ids.length) return new StepResponse([] as string[], null)
    const catalogExt = resolveCatalogExt(container)
    const query = container.resolve(ContainerRegistrationKeys.QUERY)
    const records = await catalogExt.listProductModerations({ product_id: product_ids })
    const byProduct = new Map(records.map((r) => [r.product_id, r]))
    const { data: products } = await query.graph({ entity: "product", fields: ["id", "status"], filters: { id: product_ids } })
    const now = new Date()
    const pending = records.filter((r) => r.status === "pending")
    const legacyDrafts = (products as any[]).filter((p) => !byProduct.has(p.id) && p.status === ProductStatus.DRAFT).map((p) => p.id)
    if (pending.length) {
      await catalogExt.updateProductModerations(pending.map((r) => ({ id: r.id, status: "approved" as const, reviewed_at: now, reason: null })))
    }
    const created = legacyDrafts.length
      ? await catalogExt.createProductModerations(legacyDrafts.map((id) => ({ product_id: id, status: "approved" as const, submitted_at: now, reviewed_at: now })))
      : []
    return new StepResponse(
      [...pending.map((r) => r.product_id), ...legacyDrafts],
      { restore: pending.map((r) => ({ id: r.id, status: r.status, reviewed_at: r.reviewed_at, reason: r.reason })), created: created.map((c) => c.id) }
    )
  },
  async (comp, { container }) => {
    if (!comp) return
    const catalogExt = resolveCatalogExt(container)
    if (comp.restore.length) await catalogExt.updateProductModerations(comp.restore as any)
    if (comp.created.length) await catalogExt.deleteProductModerations(comp.created)
  }
)

/** The vendor's own stock location (both channels). Idempotent, so it needs no compensation. */
export const ensureVendorStockLocationStep = createStep("ensure-vendor-stock-location", async ({ vendor_id }: { vendor_id: string }, { container }) => {
  const vendor = await resolveMarketplace(container).retrieveVendor(vendor_id)
  const context = await loadCatalogContext(container)
  const location = await ensureVendorStockLocation(container, vendor, { salesChannelIds: [context.businessChannelId, context.consumerChannelId] })
  return new StepResponse(location.id)
})

/**
 * Admin decision on a vendor application. Approving activates the vendor, makes sure it has its stock location and
 * approves (publishes) its pending products; rejecting keeps them pending and hidden.
 */
export const reviewVendorWorkflow = createWorkflow("review-vendor", (input: ReviewVendorInput) => {
  const reviewed = reviewVendorStep(input)

  when("vendor-approved", { input }, ({ input }) => input.decision === "approve").then(() => {
    ensureVendorStockLocationStep({ vendor_id: input.vendor_id })
  })

  when("vendor-approved-with-products", { input, reviewed }, ({ input, reviewed }) => input.decision === "approve" && reviewed.product_ids.length > 0).then(
    () => {
      const approved = approvePendingVendorProductsStep({ product_ids: reviewed.product_ids })
      const update = transform({ approved }, ({ approved }) => ({
        selector: { id: approved.length ? approved : ["__none__"] },
        update: { status: ProductStatus.PUBLISHED },
      }))
      updateProductsWorkflow.runAsStep({ input: update })
    }
  )

  return new WorkflowResponse(reviewed)
})
