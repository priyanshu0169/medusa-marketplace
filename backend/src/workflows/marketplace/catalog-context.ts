import { MedusaContainer } from "@medusajs/framework/types"
import { MedusaError, Modules } from "@medusajs/framework/utils"

export type CatalogContext = {
  businessChannelId: string
  consumerChannelId: string
  shippingProfileId: string
  locationId: string
  /** The store's default currency: vendor prices are entered in it (INR once the India market is set up). */
  currencyCode: string
  /** Portal vendors confirm each order against real stock, so they accept backorders (the default). */
  allowBackorder?: boolean
}

/**
 * Where vendor products are placed: the Business/Consumer sales channels
 * (identified by metadata.marketplace_channel), the default shipping profile,
 * the store's default stock location (vendor products use the vendor's own
 * location instead) and the store's default currency.
 */
export async function loadCatalogContext(container: MedusaContainer): Promise<CatalogContext> {
  const channels = await container.resolve(Modules.SALES_CHANNEL).listSalesChannels()
  const byCode = (code: string) =>
    channels.find((c) => (c.metadata as Record<string, unknown> | null)?.marketplace_channel === code)
  const [profile] = await container.resolve(Modules.FULFILLMENT).listShippingProfiles({ type: "default" })
  const [store] = await container.resolve(Modules.STORE).listStores({}, { relations: ["supported_currencies"] })
  const currencyCode =
    store?.supported_currencies?.find((c: any) => c.is_default)?.currency_code ?? store?.supported_currencies?.[0]?.currency_code

  const business = byCode("business")
  const consumer = byCode("consumer")
  if (!business || !consumer || !profile || !store?.default_location_id || !currencyCode) {
    throw new MedusaError(MedusaError.Types.NOT_FOUND, "Marketplace catalog is not set up. Run the seed first.")
  }
  return {
    businessChannelId: business.id,
    consumerChannelId: consumer.id,
    shippingProfileId: profile.id,
    locationId: store.default_location_id,
    currencyCode,
  }
}

export const slugify = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")
