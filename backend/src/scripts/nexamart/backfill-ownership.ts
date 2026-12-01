import { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, Modules, ProductStatus } from "@medusajs/framework/utils"
import { MARKETPLACE_MODULE } from "../../modules/marketplace"
import { resolveCatalogExt } from "../../workflows/marketplace/catalog-taxonomy"
import { resolveMarketplace } from "../../workflows/marketplace/utils"
import { ensureVendorStockLocation } from "../../workflows/marketplace/vendor-stock-location"
import { marketplaceChannels } from "./market"

/**
 * Brings data from before Phase 1 in line with it, idempotently:
 * - every product with a vendor offer gets an owner link to that offer's vendor;
 * - every vendor gets its own stock location (existing stock stays where it is);
 * - every vendor product gets a moderation record (published → approved, draft of an onboarding vendor → pending,
 *   other drafts → draft).
 */
export async function backfillVendorOwnership(container: MedusaContainer) {
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const link = container.resolve(ContainerRegistrationKeys.LINK)
  const catalogExt = resolveCatalogExt(container)
  const report = { owner_links: 0, locations: 0, moderation_records: 0 }

  const { data: products } = await query.graph({
    entity: "product",
    fields: ["id", "status", "vendor.id", "variants.vendor_offer.vendor_id"],
  })
  const vendors = await resolveMarketplace(container).listVendors({}, { take: 1000 })
  const vendorById = new Map(vendors.map((v) => [v.id, v]))
  const owned = (products as any[])
    .map((p) => ({ p, vendorId: (p.variants ?? []).map((v: any) => v.vendor_offer?.vendor_id).find(Boolean) as string | undefined }))
    .filter((x) => x.vendorId && vendorById.has(x.vendorId))

  const missingLinks = owned.filter(({ p }) => !p.vendor)
  if (missingLinks.length) {
    await link.create(missingLinks.map(({ p, vendorId }) => ({ [Modules.PRODUCT]: { product_id: p.id }, [MARKETPLACE_MODULE]: { vendor_id: vendorId } })))
    report.owner_links = missingLinks.length
  }

  const channels = Object.values(await marketplaceChannels(container))
  for (const vendor of vendors) {
    const { created } = await ensureVendorStockLocation(container, vendor, { salesChannelIds: channels })
    if (created) report.locations++
  }

  const records = await catalogExt.listProductModerations({ product_id: owned.map(({ p }) => p.id) }, { take: 10000 })
  const moderated = new Set(records.map((r) => r.product_id))
  const missing = owned.filter(({ p }) => !moderated.has(p.id))
  if (missing.length) {
    const now = new Date()
    await catalogExt.createProductModerations(
      missing.map(({ p, vendorId }) => {
        const vendor = vendorById.get(vendorId!)!
        const status = p.status === ProductStatus.PUBLISHED ? "approved" : vendor.status === "onboarding" ? "pending" : "draft"
        return { product_id: p.id, vendor_id: vendorId!, status, submitted_at: status === "draft" ? null : now, reviewed_at: status === "approved" ? now : null }
      }) as any
    )
    report.moderation_records = missing.length
  }
  return report
}
