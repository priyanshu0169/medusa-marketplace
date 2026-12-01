import { MedusaContainer } from "@medusajs/framework/types"
import { ModerationStatus } from "../../modules/catalog-ext/rules/moderation"
import { TaxonomyData } from "../../modules/catalog-ext/rules/taxonomy"
import { CatalogContext, loadCatalogContext } from "./catalog-context"
import { loadTaxonomy, resolveTaxonomyOrThrow } from "./catalog-taxonomy"
import { createVendorProductsWorkflow, VendorProductInput } from "./create-vendor-products"
import { ensureProductImages } from "./product-images"
import { ensureVendorStockLocation } from "./vendor-stock-location"

export type VendorRef = { id: string; code: string; name: string; status: string }

/**
 * Everything around the product workflow that a vendor upload and the seed share: validate taxonomy (all rows,
 * before anything is written), make sure the vendor has its stock location, give products without images their
 * generated image, then create products, offers, stock and catalog records.
 */
export async function addVendorProducts(
  container: MedusaContainer,
  vendor: VendorRef,
  products: VendorProductInput[],
  opts: {
    moderation?: ModerationStatus[]
    context?: CatalogContext
    taxonomy?: TaxonomyData
    allowBackorder?: boolean
    address?: Parameters<typeof ensureVendorStockLocation>[2]["address"]
  } = {}
) {
  const data = opts.taxonomy ?? (await loadTaxonomy(container))
  const taxonomy = await resolveTaxonomyOrThrow(container, products, data)
  const context = opts.context ?? (await loadCatalogContext(container))
  const location = await ensureVendorStockLocation(container, vendor, {
    salesChannelIds: [context.businessChannelId, context.consumerChannelId],
    address: opts.address,
  })
  const withImages = await ensureProductImages(container, vendor.code, products, taxonomy, data)
  const { result } = await createVendorProductsWorkflow(container).run({
    input: {
      vendor: { id: vendor.id, code: vendor.code, status: vendor.status },
      context: {
        ...context,
        locationId: location.id,
        ...(opts.allowBackorder !== undefined ? { allowBackorder: opts.allowBackorder } : {}),
      },
      products: withImages,
      taxonomy,
      moderation: opts.moderation,
    },
  })
  return result
}
