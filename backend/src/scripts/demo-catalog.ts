import { CreateInventoryLevelInput, MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, Modules, ProductStatus } from "@medusajs/framework/utils"
import { createInventoryLevelsWorkflow, createProductsWorkflow } from "@medusajs/medusa/core-flows"
import { MARKETPLACE_MODULE } from "../modules/marketplace"
import { VENDOR_PORTAL_ADAPTER } from "../modules/marketplace/adapters/vendor-portal-adapter"
import { buyerPriceFromReference } from "../modules/marketplace/pricing"
import MarketplaceModuleService from "../modules/marketplace/service"
import { slugify } from "../workflows/marketplace/catalog-context"

/*
 * Demo catalog builder shared by the seed (fresh database) and seed-variant-products.ts
 * (existing database). Synthetic demo data only.
 */

/** Units on hand when a demo variant doesn't say. Mock vendors get effectively unlimited stock. */
export const DEFAULT_DEMO_STOCK = 1_000_000

export type DemoVariant = { value: string; vendor_sku: string; reference_price: number; stock?: number }

type DemoProductBase = { vendor: string; title: string; description: string; consumer: boolean }

/** Either one "Pack: Standard" variant (the default), or an option with several variants. */
export type DemoProduct = DemoProductBase &
  (
    | { vendor_sku: string; reference_price: number; stock?: number; option?: undefined; variants?: undefined }
    | { option: { title: string; values: string[] }; variants: DemoVariant[] }
  )

export type DemoCatalogContext = {
  vendorByCode: Record<string, { id: string; adapter_type: string }>
  shippingProfileId: string
  businessChannelId: string
  consumerChannelId: string
  stockLocationId: string
}

export type DemoCatalogReport = {
  offersCreated: string[]
  stockLevelsCreated: string[]
  /** Demo variants whose SKU doesn't exist (only possible if a product was edited by hand). */
  missingVariants: string[]
}

export const demoHandle = (p: DemoProduct) => slugify(p.title)
export const demoSku = (vendorSku: string) => `MKT-${vendorSku}`

export const demoVariants = (p: DemoProduct): DemoVariant[] =>
  p.variants ?? [{ value: "Standard", vendor_sku: p.vendor_sku, reference_price: p.reference_price, stock: p.stock }]

const demoOption = (p: DemoProduct) => p.option ?? { title: "Pack", values: ["Standard"] }

/** Creates the products with all their variants, then their vendor offers, links and stock levels. */
export async function createDemoCatalogProducts(
  container: MedusaContainer,
  products: DemoProduct[],
  ctx: DemoCatalogContext
) {
  const { result } = await createProductsWorkflow(container).run({
    input: {
      products: products.map((p) => {
        const option = demoOption(p)
        const vendor = ctx.vendorByCode[p.vendor]
        return {
          title: p.title,
          handle: demoHandle(p),
          description: p.description,
          status: ProductStatus.PUBLISHED,
          shipping_profile_id: ctx.shippingProfileId,
          metadata: { vendor_code: p.vendor },
          options: [{ title: option.title, values: option.values }],
          variants: demoVariants(p).map((v) => ({
            title: v.value,
            sku: demoSku(v.vendor_sku),
            options: { [option.title]: v.value },
            // Portal vendors confirm orders against real stock, so checkout must not block on it.
            allow_backorder: vendor.adapter_type === VENDOR_PORTAL_ADAPTER,
            prices: [{ amount: buyerPriceFromReference(v.reference_price), currency_code: "usd" }],
          })),
          sales_channels: p.consumer
            ? [{ id: ctx.businessChannelId }, { id: ctx.consumerChannelId }]
            : [{ id: ctx.businessChannelId }],
        }
      }),
    },
  })
  await ensureDemoOffersAndStock(container, products, ctx)
  return result
}

/**
 * Per variant (by SKU): creates the vendor offer and its link, and the stock level at the
 * demo location, when missing. Safe to rerun; this is what repairs an interrupted run.
 */
export async function ensureDemoOffersAndStock(
  container: MedusaContainer,
  products: DemoProduct[],
  ctx: DemoCatalogContext
): Promise<DemoCatalogReport> {
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const link = container.resolve(ContainerRegistrationKeys.LINK)
  const marketplace = container.resolve<MarketplaceModuleService>(MARKETPLACE_MODULE)
  const report: DemoCatalogReport = { offersCreated: [], stockLevelsCreated: [], missingVariants: [] }

  const wanted = products.flatMap((p) => demoVariants(p).map((v) => ({ product: p, variant: v, sku: demoSku(v.vendor_sku) })))
  if (!wanted.length) {
    return report
  }
  const { data: variants } = await query.graph({
    entity: "product_variant",
    fields: [
      "id",
      "sku",
      "vendor_offer.id",
      "inventory_items.inventory_item_id",
      "inventory_items.inventory.location_levels.location_id",
    ],
    filters: { sku: wanted.map((w) => w.sku) },
  })
  const bySku = new Map((variants as any[]).map((v) => [v.sku, v]))

  const levels: CreateInventoryLevelInput[] = []
  for (const w of wanted) {
    const variant = bySku.get(w.sku)
    if (!variant) {
      report.missingVariants.push(w.sku)
      continue
    }
    if (!variant.vendor_offer) {
      const offer = await marketplace.createVendorOffers({
        vendor_id: ctx.vendorByCode[w.product.vendor].id,
        vendor_sku: w.variant.vendor_sku,
        reference_price: w.variant.reference_price,
        active: true,
      })
      await link.create({
        [Modules.PRODUCT]: { product_variant_id: variant.id },
        [MARKETPLACE_MODULE]: { vendor_offer_id: offer.id },
      })
      report.offersCreated.push(w.sku)
    }
    const item = variant.inventory_items?.[0]
    const hasLevel = (item?.inventory?.location_levels ?? []).some((l: any) => l.location_id === ctx.stockLocationId)
    if (item && !hasLevel) {
      levels.push({
        location_id: ctx.stockLocationId,
        inventory_item_id: item.inventory_item_id,
        stocked_quantity: w.variant.stock ?? DEFAULT_DEMO_STOCK,
      })
      report.stockLevelsCreated.push(w.sku)
    }
  }
  if (levels.length) {
    await createInventoryLevelsWorkflow(container).run({ input: { inventory_levels: levels } })
  }
  return report
}
