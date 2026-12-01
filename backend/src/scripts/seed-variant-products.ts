import { ExecArgs, MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { MARKETPLACE_MODULE } from "../modules/marketplace"
import MarketplaceModuleService from "../modules/marketplace/service"
import {
  createDemoCatalogProducts,
  DemoCatalogContext,
  demoHandle,
  demoVariants,
  ensureDemoOffersAndStock,
} from "./demo-catalog"
import { DEMO_PRODUCTS } from "./seed-marketplace"

export type VariantProductsResult = {
  created: string[]
  offersRepaired: string[]
  stockLevelsRepaired: string[]
  missingVariants: string[]
}

/**
 * Adds the multi-variant demo products to a database seeded before they existed (the seed
 * skips itself once vendors exist). Per variant it also adds a missing vendor offer, link or
 * stock level, so rerunning repairs an interrupted run. Nothing else is created or changed.
 */
export async function addVariantDemoProducts(container: MedusaContainer): Promise<VariantProductsResult> {
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const marketplace = container.resolve<MarketplaceModuleService>(MARKETPLACE_MODULE)
  const fulfillment = container.resolve(Modules.FULFILLMENT)
  const storeModule = container.resolve(Modules.STORE)

  const targets = DEMO_PRODUCTS.filter((p) => p.variants)

  const { data: channels } = await query.graph({ entity: "sales_channel", fields: ["id", "metadata"] })
  const channelId = (code: string) => (channels as any[]).find((c) => c.metadata?.marketplace_channel === code)?.id
  const businessChannelId = channelId("business")
  const consumerChannelId = channelId("consumer")
  if (!businessChannelId || !consumerChannelId) {
    throw new Error("Business or Consumer sales channel not found (metadata.marketplace_channel). Run the seed first.")
  }

  const codes = [...new Set(targets.map((p) => p.vendor))]
  const vendors = await marketplace.listVendors({ code: codes })
  const missingVendors = codes.filter((c) => !vendors.some((v) => v.code === c))
  if (missingVendors.length) {
    throw new Error(`Vendor(s) not found: ${missingVendors.join(", ")}. Run the seed first.`)
  }

  const [profile] = await fulfillment.listShippingProfiles({ type: "default" })
  const [store] = await storeModule.listStores()
  if (!profile || !store?.default_location_id) {
    throw new Error("Default shipping profile or the store's default stock location is missing. Run the seed first.")
  }

  const ctx: DemoCatalogContext = {
    vendorByCode: Object.fromEntries(vendors.map((v) => [v.code, v])),
    shippingProfileId: profile.id,
    businessChannelId,
    consumerChannelId,
    stockLocationId: store.default_location_id,
  }

  const { data: existing } = await query.graph({
    entity: "product",
    fields: ["handle"],
    filters: { handle: targets.map(demoHandle) },
  })
  const existingHandles = new Set((existing as any[]).map((p) => p.handle))
  const toCreate = targets.filter((p) => !existingHandles.has(demoHandle(p)))
  const toCheck = targets.filter((p) => existingHandles.has(demoHandle(p)))

  if (toCreate.length) {
    await createDemoCatalogProducts(container, toCreate, ctx)
  }
  const repairs = await ensureDemoOffersAndStock(container, toCheck, ctx)

  return {
    created: toCreate.map((p) => `${p.title} (${demoVariants(p).length} variants)`),
    offersRepaired: repairs.offersCreated,
    stockLevelsRepaired: repairs.stockLevelsCreated,
    missingVariants: repairs.missingVariants,
  }
}

/** `npx medusa exec ./src/scripts/seed-variant-products.ts` (safe to rerun). */
export default async function seedVariantProducts({ container }: ExecArgs) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const result = await addVariantDemoProducts(container)
  for (const p of result.created) logger.info(`Created ${p}`)
  for (const sku of result.offersRepaired) logger.info(`Repaired: vendor offer and link for ${sku}`)
  for (const sku of result.stockLevelsRepaired) logger.info(`Repaired: stock level for ${sku}`)
  for (const sku of result.missingVariants) logger.warn(`Variant ${sku} is missing from its product; not created (edited by hand?)`)
  const changes = result.created.length + result.offersRepaired.length + result.stockLevelsRepaired.length
  if (!changes && !result.missingVariants.length) logger.info("Multi-variant demo products: nothing to add")
}
