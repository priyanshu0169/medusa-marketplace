import { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, ProductStatus } from "@medusajs/framework/utils"
import { updateProductsWorkflow, updateRegionsWorkflow } from "@medusajs/medusa/core-flows"
import { resolveMarketplace } from "../../workflows/marketplace/utils"
import { ensureIndiaMarket, marketplaceChannels } from "./market"

const REASON = "Legacy USD demo (D3)"

/** Products priced only in USD (the legacy demo), with what retirement needs to record and restore. */
async function usdOnlyProducts(container: MedusaContainer) {
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const { data: products } = await query.graph({
    entity: "product",
    fields: ["id", "status", "metadata", "variants.id", "variants.prices.currency_code", "variants.vendor_offer.id", "variants.vendor_offer.active"],
  })
  return (products as any[]).filter((p) => {
    const currencies = new Set((p.variants ?? []).flatMap((v: any) => (v.prices ?? []).map((pr: any) => pr.currency_code)))
    return currencies.has("usd") && !currencies.has("inr")
  })
}

/**
 * Retires the legacy USD demo: unpublishes products priced only in USD and marks them `metadata.retired`, recording
 * the status each had and the vendor offers it deactivates, so `restoreUsdDemo` can undo exactly that. Also marks the
 * USD region retired and makes India the default region (setting the market up if needed). Deletes nothing: products,
 * orders and customers stay. Idempotent.
 */
export async function retireUsdDemo(container: MedusaContainer) {
  const marketplace = resolveMarketplace(container)
  const report = { products: 0, offers: 0, regions: 0, already_retired: 0 }

  const usdOnly = await usdOnlyProducts(container)
  const toRetire = usdOnly.filter((p) => !p.metadata?.retired || p.status !== ProductStatus.DRAFT)
  report.already_retired = usdOnly.length - toRetire.length
  if (toRetire.length) {
    await updateProductsWorkflow(container).run({
      input: {
        products: toRetire.map((p) => {
          const activeOffers = (p.variants ?? []).map((v: any) => v.vendor_offer).filter((o: any) => o?.active).map((o: any) => o.id)
          return {
            id: p.id,
            status: ProductStatus.DRAFT,
            metadata: {
              ...(p.metadata ?? {}),
              retired: true,
              retired_reason: REASON,
              // Kept from a first retirement if the product was republished by hand and is retired again.
              retired_from_status: p.metadata?.retired_from_status ?? p.status,
              retired_offer_ids: [...new Set([...(p.metadata?.retired_offer_ids ?? []), ...activeOffers])],
            },
          }
        }),
      } as any,
    })
    report.products = toRetire.length
  }
  const offers = usdOnly.flatMap((p) => (p.variants ?? []).map((v: any) => v.vendor_offer).filter((o: any) => o?.active))
  if (offers.length) {
    await marketplace.updateVendorOffers(offers.map((o: any) => ({ id: o.id, active: false })))
    report.offers = offers.length
  }

  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const { data: regions } = await query.graph({ entity: "region", fields: ["id", "currency_code", "metadata"] })
  for (const region of (regions as any[]).filter((r) => r.currency_code === "usd" && !r.metadata?.retired)) {
    await updateRegionsWorkflow(container).run({
      input: { selector: { id: region.id }, update: { metadata: { ...(region.metadata ?? {}), retired: true } } },
    })
    report.regions++
  }

  // India becomes the default region (and the market is complete) whatever ran before.
  const channels = await marketplaceChannels(container)
  await ensureIndiaMarket(container, { salesChannelIds: Object.values(channels) })
  return report
}

/**
 * Undoes `retireUsdDemo`: each retired product gets back the status it had (products that weren't published stay
 * unpublished), the offers retirement deactivated are reactivated, and the retirement marks are removed. India stays
 * the default region. Idempotent.
 */
export async function restoreUsdDemo(container: MedusaContainer) {
  const marketplace = resolveMarketplace(container)
  const report = { products: 0, republished: 0, offers: 0, regions: 0 }

  const retired = (await usdOnlyProducts(container)).filter((p) => p.metadata?.retired && p.metadata?.retired_reason === REASON)
  if (retired.length) {
    // Medusa removes a metadata key when it is set to "".
    await updateProductsWorkflow(container).run({
      input: {
        products: retired.map((p) => ({
          id: p.id,
          status: (p.metadata.retired_from_status ?? ProductStatus.PUBLISHED) as ProductStatus,
          metadata: { retired: "", retired_reason: "", retired_from_status: "", retired_offer_ids: "" },
        })),
      } as any,
    })
    report.products = retired.length
    report.republished = retired.filter((p) => (p.metadata.retired_from_status ?? ProductStatus.PUBLISHED) === ProductStatus.PUBLISHED).length
  }
  const offerIds = [...new Set(retired.flatMap((p) => p.metadata.retired_offer_ids ?? []))] as string[]
  if (offerIds.length) {
    await marketplace.updateVendorOffers(offerIds.map((id) => ({ id, active: true })))
    report.offers = offerIds.length
  }

  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const { data: regions } = await query.graph({ entity: "region", fields: ["id", "currency_code", "metadata"] })
  for (const region of (regions as any[]).filter((r) => r.currency_code === "usd" && r.metadata?.retired)) {
    await updateRegionsWorkflow(container).run({ input: { selector: { id: region.id }, update: { metadata: { retired: "" } } } })
    report.regions++
  }
  return report
}
