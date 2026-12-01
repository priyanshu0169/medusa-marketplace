import {
  createStep,
  createWorkflow,
  StepResponse,
  transform,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { createProductsWorkflow } from "@medusajs/medusa/core-flows"
import { CATALOG_EXT_MODULE } from "../../modules/catalog-ext"
import { ModerationStatus, productStatusFor } from "../../modules/catalog-ext/rules/moderation"
import { ResolvedTaxonomy } from "../../modules/catalog-ext/rules/taxonomy"
import { MARKETPLACE_MODULE } from "../../modules/marketplace"
import { CatalogContext, slugify } from "./catalog-context"
import { resolveCatalogExt } from "./catalog-taxonomy"
import { resolveMarketplace } from "./utils"

export type VendorVariantInput = {
  title: string
  vendor_sku: string
  /** Selling price in major units of the catalog currency, tax-inclusive (D2: no markup). */
  price: number
  stock: number
  options: Record<string, string>
}

export type VendorProductInput = {
  title: string
  description?: string | null
  vendor_sku: string
  /** Selling price in major units of the catalog currency, tax-inclusive (D2: no markup). */
  price: number
  stock: number
  /** Also list in the Consumer (B2C) channel. Business is always on. */
  consumer?: boolean
  category_handle?: string | null
  brand_slug?: string | null
  attributes?: Record<string, unknown> | null
  /** Seed only: several variants (each its own SKU, offer and stock). The vendor API sends one variant per row. */
  options?: Array<{ title: string; values: string[] }>
  variants?: VendorVariantInput[]
  handle?: string
  thumbnail?: string | null
  images?: string[]
  metadata?: Record<string, unknown>
}

export type CreateVendorProductsInput = {
  vendor: { id: string; code: string; status: string }
  /** Includes the vendor's own stock location and the catalog currency. */
  context: CatalogContext & { locationId: string }
  products: VendorProductInput[]
  /** Resolved and validated before the workflow runs (resolveTaxonomyOrThrow), one per product. */
  taxonomy: ResolvedTaxonomy[]
  /** Initial moderation status: vendors always start `pending`; the seed may place products in other states. */
  moderation?: ModerationStatus[]
}

type CreatedProduct = { id: string; title: string; variants: Array<{ id: string; sku: string | null }> }

export const variantSku = (vendorCode: string, vendorSku: string) => `MKT-${vendorCode.toUpperCase()}-${vendorSku}`

/** The variants of a row: its own list (seed), or one "Standard" variant from the row's fields. */
export function variantsOf(p: VendorProductInput): { options: Array<{ title: string; values: string[] }>; variants: VendorVariantInput[] } {
  if (p.variants?.length) return { options: p.options ?? [], variants: p.variants }
  return {
    options: [{ title: "Pack", values: ["Standard"] }],
    variants: [{ title: "Standard", vendor_sku: p.vendor_sku, price: p.price, stock: p.stock, options: { Pack: "Standard" } }],
  }
}

/**
 * Creates one vendor offer per variant (the commission base is the selling price), links it, and stocks the
 * variant at the vendor's location.
 */
export const createVendorOffersAndStockStep = createStep(
  "create-vendor-offers-and-stock",
  async ({ input, products }: { input: CreateVendorProductsInput; products: CreatedProduct[] }, { container }) => {
    const marketplace = resolveMarketplace(container)
    const link = container.resolve(ContainerRegistrationKeys.LINK)
    const query = container.resolve(ContainerRegistrationKeys.QUERY)
    const inventory = container.resolve(Modules.INVENTORY)

    const offerIds: string[] = []
    const links: any[] = []
    const levels: Array<{ inventory_item_id: string; location_id: string }> = []

    for (const [i, product] of products.entries()) {
      for (const spec of variantsOf(input.products[i]).variants) {
        const variant = product.variants.find((v) => v.sku === variantSku(input.vendor.code, spec.vendor_sku))
        if (!variant) continue
        const offer = await marketplace.createVendorOffers({
          vendor_id: input.vendor.id,
          vendor_sku: spec.vendor_sku,
          reference_price: spec.price,
          active: true,
        })
        offerIds.push(offer.id)
        const def = {
          [Modules.PRODUCT]: { product_variant_id: variant.id },
          [MARKETPLACE_MODULE]: { vendor_offer_id: offer.id },
        }
        await link.create(def)
        links.push(def)

        const { data } = await query.graph({
          entity: "product_variant",
          fields: ["inventory_items.inventory_item_id"],
          filters: { id: variant.id },
        })
        const inventoryItemId = (data[0] as any)?.inventory_items?.[0]?.inventory_item_id
        if (inventoryItemId) {
          await inventory.createInventoryLevels({
            inventory_item_id: inventoryItemId,
            location_id: input.context.locationId,
            stocked_quantity: spec.stock,
          })
          levels.push({ inventory_item_id: inventoryItemId, location_id: input.context.locationId })
        }
      }
    }
    return new StepResponse({ offer_ids: offerIds }, { offerIds, links, levels })
  },
  async (compensation, { container }) => {
    if (!compensation) return
    const inventory = container.resolve(Modules.INVENTORY)
    for (const level of compensation.levels) {
      const found = await inventory.listInventoryLevels(level)
      if (found.length) await inventory.deleteInventoryLevels(found.map((l) => l.id))
    }
    if (compensation.links.length) {
      await container.resolve(ContainerRegistrationKeys.LINK).dismiss(compensation.links)
    }
    if (compensation.offerIds.length) {
      await resolveMarketplace(container).deleteVendorOffers(compensation.offerIds)
    }
  }
)

/** Owner and brand links, typed attribute values and the moderation record of each new product. */
export const createCatalogRecordsStep = createStep(
  "create-vendor-catalog-records",
  async ({ input, products }: { input: CreateVendorProductsInput; products: CreatedProduct[] }, { container }) => {
    const link = container.resolve(ContainerRegistrationKeys.LINK)
    const catalogExt = resolveCatalogExt(container)
    const links: any[] = []
    const now = new Date()
    for (const [i, product] of products.entries()) {
      links.push({ [Modules.PRODUCT]: { product_id: product.id }, [MARKETPLACE_MODULE]: { vendor_id: input.vendor.id } })
      const tax = input.taxonomy[i]
      if (tax?.brand_id) links.push({ [Modules.PRODUCT]: { product_id: product.id }, [CATALOG_EXT_MODULE]: { brand_id: tax.brand_id } })
    }
    if (links.length) await link.create(links)

    const values = products.flatMap((product, i) =>
      (input.taxonomy[i]?.values ?? []).map((v) => ({
        product_id: product.id,
        attribute_definition_id: v.attribute_definition_id,
        value_text: v.value_text,
        value_number: v.value_number,
        value_boolean: v.value_boolean,
      }))
    )
    const created = values.length ? await catalogExt.createProductAttributeValues(values) : []
    const moderations = await catalogExt.createProductModerations(
      products.map((product, i) => {
        const status = input.moderation?.[i] ?? "pending"
        return {
          product_id: product.id,
          vendor_id: input.vendor.id,
          status,
          submitted_at: status === "draft" ? null : now,
          reviewed_at: ["approved", "rejected", "changes_requested"].includes(status) ? now : null,
        }
      })
    )
    return new StepResponse(
      { moderation_ids: moderations.map((m) => m.id) },
      { links, valueIds: created.map((v) => v.id), moderationIds: moderations.map((m) => m.id) }
    )
  },
  async (compensation, { container }) => {
    if (!compensation) return
    const catalogExt = resolveCatalogExt(container)
    if (compensation.moderationIds.length) await catalogExt.deleteProductModerations(compensation.moderationIds)
    if (compensation.valueIds.length) await catalogExt.deleteProductAttributeValues(compensation.valueIds)
    if (compensation.links.length) await container.resolve(ContainerRegistrationKeys.LINK).dismiss(compensation.links)
  }
)

/**
 * Adds products to a vendor's catalog using Medusa's own product workflow. The vendor sets the selling price
 * (tax-inclusive, in the catalog currency); products start `pending` and are published only when approved. Portal
 * vendors allow backorders: the marketplace takes the order and the vendor confirms it against real stock.
 */
export const createVendorProductsWorkflow = createWorkflow(
  "create-vendor-products",
  (input: CreateVendorProductsInput) => {
    const productsInput = transform({ input }, ({ input }) => ({
      products: input.products.map((p, i) => {
        const tax = input.taxonomy[i]
        const { options, variants } = variantsOf(p)
        const images = [...(p.thumbnail ? [p.thumbnail] : []), ...(p.images ?? [])]
        return {
          title: p.title.trim(),
          handle: p.handle ?? `${slugify(p.title)}-${input.vendor.code}`,
          description: p.description?.trim() || null,
          status: productStatusFor(input.moderation?.[i] ?? "pending") as any,
          shipping_profile_id: input.context.shippingProfileId,
          ...(tax?.type_id ? { type_id: tax.type_id } : {}),
          ...(tax?.category_id ? { category_ids: [tax.category_id] } : {}),
          ...(p.thumbnail ? { thumbnail: p.thumbnail } : {}),
          ...(images.length ? { images: [...new Set(images)].map((url) => ({ url })) } : {}),
          metadata: {
            ...(p.metadata ?? {}),
            vendor_code: input.vendor.code,
            ...(tax?.hsn_code ? { hsn_code: tax.hsn_code } : {}),
          },
          options,
          variants: variants.map((v) => ({
            title: v.title,
            sku: variantSku(input.vendor.code, v.vendor_sku),
            options: v.options,
            manage_inventory: true,
            allow_backorder: input.context.allowBackorder ?? true,
            prices: [{ amount: v.price, currency_code: input.context.currencyCode }],
          })),
          sales_channels: p.consumer
            ? [{ id: input.context.businessChannelId }, { id: input.context.consumerChannelId }]
            : [{ id: input.context.businessChannelId }],
        }
      }),
    }))

    const products = createProductsWorkflow.runAsStep({ input: productsInput })
    const offers = createVendorOffersAndStockStep({ input, products } as any)
    const records = createCatalogRecordsStep({ input, products } as any)
    return new WorkflowResponse({ products, offers, records })
  }
)
