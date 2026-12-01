import { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import {
  createApiKeysWorkflow,
  createCustomerAccountWorkflow,
  createRegionsWorkflow,
  createSalesChannelsWorkflow,
  createShippingOptionsWorkflow,
  createShippingProfilesWorkflow,
  createStockLocationsWorkflow,
  createTaxRegionsWorkflow,
  linkCustomersToCustomerGroupWorkflow,
  linkSalesChannelsToApiKeyWorkflow,
  linkSalesChannelsToStockLocationWorkflow,
  updateSalesChannelsWorkflow,
  updateStoresWorkflow,
} from "@medusajs/medusa/core-flows"
import { MARKETPLACE_MODULE } from "../modules/marketplace"
import { VENDOR_PORTAL_ADAPTER } from "../modules/marketplace/adapters/vendor-portal-adapter"
import MarketplaceModuleService from "../modules/marketplace/service"
import { createDemoCatalogProducts, DemoProduct } from "./demo-catalog"
import { demoPasswordPolicy } from "./demo-passwords"
import { createVendorAccountWorkflow } from "../workflows/marketplace/create-vendor-account"
import { addVendorProducts } from "../workflows/marketplace/add-vendor-products"
import { ensureVerifiedBusinessGroup } from "../workflows/marketplace/verified-business"

/*
 * Synthetic demo data only: generic products, fictitious vendors and buyers
 * (reserved .example domains). No clinical/therapeutic claims.
 */

export const DEMO_VENDORS = [
  {
    code: "apex",
    name: "Apex Clinical Supply",
    adapter_type: "mock-vendor-a",
    integration_type: "REST JSON API (mock)",
    supported_capabilities: ["order_submit", "status_lookup"],
    commission_rate: 0.1,
    adapter_config: { simulation_mode: "accept" },
  },
  {
    code: "brightline",
    name: "Brightline Equipment Co.",
    adapter_type: "mock-vendor-b",
    integration_type: "EDI 850 purchase order (mock)",
    supported_capabilities: ["order_submit", "status_lookup"],
    commission_rate: 0.1,
    adapter_config: { simulation_mode: "accept" },
  },
  {
    // A vendor without an API: accepts or rejects each order in the vendor portal.
    code: "cedar",
    name: "Cedar Wellness Goods",
    adapter_type: VENDOR_PORTAL_ADAPTER,
    integration_type: "Vendor portal (manual accept/reject)",
    supported_capabilities: ["portal_orders", "catalog_upload", "inventory"],
    commission_rate: 0.1,
    adapter_config: {},
    contact_name: "Riley Chen",
    email: "orders@cedar-wellness.example",
  },
] as const

/** Vendor portal logins (synthetic). Cedar is active; Northwind is a pending application. */
export const DEMO_VENDOR_LOGINS = {
  cedar: { email: "orders@cedar-wellness.example", password: "demo-vendor-1" },
  northwind: { email: "applications@northwind-linen.example", password: "demo-vendor-2" },
}

export const DEMO_PENDING_VENDOR = {
  vendor: {
    name: "Northwind Linen Co.",
    contact_name: "Avery Patel",
    email: DEMO_VENDOR_LOGINS.northwind.email,
    phone: "+1 555 0142",
    description: "Reusable textiles for clinics and wellness studios. Synthetic demo vendor.",
  },
  products: [
    { title: "Cotton Exam Gown, Pack of 10", vendor_sku: "NWL-GWN-10", price: 88, stock: 25, consumer: false,
      description: "Reusable snap-shoulder gowns, one size. Synthetic demo product." },
    { title: "Waffle Hand Towels, Set of 12", vendor_sku: "NWL-TWL-12", price: 39.6, stock: 60, consumer: true,
      description: "Quick-dry cotton towels. Synthetic demo product." },
  ],
}

/** `stock` is units on hand; without it a variant gets DEFAULT_DEMO_STOCK (mock vendors). */
type SeedProduct = DemoProduct & { vendor: (typeof DEMO_VENDORS)[number]["code"] }

export const DEMO_PRODUCTS: SeedProduct[] = [
  { vendor: "apex", title: "Nitrile Exam Gloves, Box of 100", vendor_sku: "APX-GLV-100", reference_price: 12, consumer: true,
    description: "Powder-free disposable gloves, medium. Synthetic demo product." },
  { vendor: "apex", title: "Exam Table Paper Roll, 12-Pack", vendor_sku: "APX-ETP-12", reference_price: 45, consumer: false,
    description: "Smooth-finish paper rolls, 21 in × 225 ft. Synthetic demo product." },
  { vendor: "apex", title: "Stainless Instrument Tray", vendor_sku: "APX-TRY-01", reference_price: 18, consumer: false,
    description: "Reusable flat tray, 10 × 14 in. Synthetic demo product." },
  { vendor: "brightline", title: "Adjustable Rolling Stool", vendor_sku: "BRT-STL-200", reference_price: 100, consumer: true,
    description: "Pneumatic height adjustment, five-caster base. Synthetic demo product." },
  { vendor: "brightline", title: "LED Exam Light with Mobile Stand", vendor_sku: "BRT-LGT-450", reference_price: 180, consumer: false,
    description: "Flexible gooseneck, dimmable. Synthetic demo product." },
  { vendor: "brightline", title: "Wall-Mounted Supply Cabinet", vendor_sku: "BRT-CAB-300", reference_price: 220, consumer: false,
    description: "Lockable steel cabinet with two shelves. Synthetic demo product." },
  { vendor: "cedar", title: "Insulated Water Bottle, 750 ml", vendor_sku: "CDR-BTL-750", reference_price: 15, consumer: true, stock: 40,
    description: "Double-wall stainless steel bottle. Synthetic demo product." },
  { vendor: "cedar", title: "Non-Slip Exercise Mat", vendor_sku: "CDR-MAT-06", reference_price: 30, consumer: true, stock: 5,
    description: "6 mm cushioned mat with carry strap. Synthetic demo product." },
  { vendor: "cedar", title: "Waiting Room Magazine Rack", vendor_sku: "CDR-RCK-01", reference_price: 60, consumer: false, stock: 3,
    description: "Bamboo floor rack with four pockets. Synthetic demo product." },
  // Multi-variant products (product detail page demo). Medium is low on stock and Large is sold out;
  // mock vendors don't accept backorders, so Medusa enforces both.
  { vendor: "apex", title: "Vinyl Exam Gloves, Box of 100", consumer: true,
    description: "Powder-free, latex-free disposable gloves. Synthetic demo product.",
    option: { title: "Size", values: ["Small", "Medium", "Large"] },
    variants: [
      { value: "Small", vendor_sku: "APX-VGL-S", reference_price: 9 },
      { value: "Medium", vendor_sku: "APX-VGL-M", reference_price: 9, stock: 6 },
      { value: "Large", vendor_sku: "APX-VGL-L", reference_price: 10, stock: 0 },
    ] },
  { vendor: "brightline", title: "Exam Room Step Stool", consumer: false,
    description: "Steel step stool with a non-slip tread and handrail. Synthetic demo product.",
    option: { title: "Steps", values: ["One step", "Two steps"] },
    variants: [
      { value: "One step", vendor_sku: "BRT-STP-1", reference_price: 40 },
      { value: "Two steps", vendor_sku: "BRT-STP-2", reference_price: 55 },
    ] },
]

// One storefront brand. The tenant model stays so branding is configuration, not code.
export const DEMO_TENANTS = [
  {
    slug: "marketplace",
    name: "Meridian Marketplace",
    tagline: "Approved suppliers. One cart. One order.",
    logo_text: "MERIDIAN",
    primary_color: "#1f3a5f",
    accent_color: "#f2a541",
    enabled_channels: ["business", "consumer"],
    default_channel: "business",
    is_default: true,
  },
]

export const DEMO_BUYERS = [
  { email: "purchasing@northside-clinic.example", password: "demo-buyer-1", first_name: "Morgan", last_name: "Lee", company_name: "Northside Family Clinic" },
  { email: "orders@harbor-physio.example", password: "demo-buyer-2", first_name: "Sam", last_name: "Okafor", company_name: "Harbor Physio Group" },
  { email: "jamie.rivera@example.com", password: "demo-buyer-3", first_name: "Jamie", last_name: "Rivera", company_name: undefined },
]

export async function seedMarketplace(container: MedusaContainer) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const link = container.resolve(ContainerRegistrationKeys.LINK)
  const marketplace = container.resolve<MarketplaceModuleService>(MARKETPLACE_MODULE)
  const fulfillmentModuleService = container.resolve(Modules.FULFILLMENT)
  const storeModuleService = container.resolve(Modules.STORE)
  const authModuleService = container.resolve(Modules.AUTH)

  if ((await marketplace.listVendors()).length) {
    logger.info("Marketplace demo data already present; skipping seed. (npm run db:reset to start over)")
    return
  }

  logger.info("Seeding store, channels and region...")
  const [store] = await storeModuleService.listStores()

  const { result: channels } = await createSalesChannelsWorkflow(container).run({
    input: {
      salesChannelsData: [
        { name: "Business (B2B)", description: "Approved business buyers and clinics" },
        { name: "Consumer (B2C)", description: "Consumers, incl. clinic-branded storefronts" },
      ],
    },
  })
  const [businessChannel, consumerChannel] = channels
  // The storefront maps its Business/Consumer switch to sales channels via this metadata key.
  for (const [channel, code] of [[businessChannel, "business"], [consumerChannel, "consumer"]] as const) {
    await updateSalesChannelsWorkflow(container).run({
      input: { selector: { id: channel.id }, update: { metadata: { marketplace_channel: code } } },
    })
  }

  await updateStoresWorkflow(container).run({
    input: {
      selector: { id: store.id },
      update: {
        name: "Meridian Marketplace (PoC)",
        supported_currencies: [{ currency_code: "usd", is_default: true }],
        default_sales_channel_id: businessChannel.id,
      },
    },
  })

  const { result: regions } = await createRegionsWorkflow(container).run({
    input: {
      regions: [
        { name: "United States", currency_code: "usd", countries: ["us"], payment_providers: ["pp_system_default", "pp_paypal_paypal"] },
      ],
    },
  })
  const region = regions[0]

  // No tax rates configured: the demo keeps tax at 0 so allocations stay easy to follow.
  await createTaxRegionsWorkflow(container).run({ input: [{ country_code: "us", provider_id: "tp_system" }] })

  logger.info("Seeding fulfillment (vendors ship direct; one free demo shipping option)...")
  const { result: stockLocations } = await createStockLocationsWorkflow(container).run({
    input: {
      locations: [{ name: "Vendor Direct (virtual)", address: { city: "Austin", country_code: "US", address_1: "" } }],
    },
  })
  const stockLocation = stockLocations[0]
  await updateStoresWorkflow(container).run({
    input: { selector: { id: store.id }, update: { default_location_id: stockLocation.id } },
  })
  await link.create({
    [Modules.STOCK_LOCATION]: { stock_location_id: stockLocation.id },
    [Modules.FULFILLMENT]: { fulfillment_provider_id: "manual_manual" },
  })

  const shippingProfiles = await fulfillmentModuleService.listShippingProfiles({ type: "default" })
  let shippingProfile = shippingProfiles[0]
  if (!shippingProfile) {
    const { result } = await createShippingProfilesWorkflow(container).run({
      input: { data: [{ name: "Default Shipping Profile", type: "default" }] },
    })
    shippingProfile = result[0]
  }

  const fulfillmentSet = await fulfillmentModuleService.createFulfillmentSets({
    name: "Vendor direct shipping",
    type: "shipping",
    service_zones: [{ name: "United States", geo_zones: [{ country_code: "us", type: "country" }] }],
  })
  await link.create({
    [Modules.STOCK_LOCATION]: { stock_location_id: stockLocation.id },
    [Modules.FULFILLMENT]: { fulfillment_set_id: fulfillmentSet.id },
  })

  await createShippingOptionsWorkflow(container).run({
    input: [
      {
        name: "Vendor direct shipping (demo, free)",
        price_type: "flat",
        provider_id: "manual_manual",
        service_zone_id: fulfillmentSet.service_zones[0].id,
        shipping_profile_id: shippingProfile.id,
        type: { label: "Vendor direct", description: "Each vendor ships its own suborder.", code: "vendor-direct" },
        prices: [
          { currency_code: "usd", amount: 0 },
          { region_id: region.id, amount: 0 },
        ],
        rules: [
          { attribute: "enabled_in_store", value: "true", operator: "eq" },
          { attribute: "is_return", value: "false", operator: "eq" },
        ],
      },
    ],
  })

  await linkSalesChannelsToStockLocationWorkflow(container).run({
    input: { id: stockLocation.id, add: [businessChannel.id, consumerChannel.id] },
  })

  logger.info("Seeding publishable API keys (one per channel)...")
  const { result: apiKeys } = await createApiKeysWorkflow(container).run({
    input: {
      api_keys: [
        { title: "Business storefront", type: "publishable", created_by: "" },
        { title: "Consumer storefront", type: "publishable", created_by: "" },
      ],
    },
  })
  await linkSalesChannelsToApiKeyWorkflow(container).run({ input: { id: apiKeys[0].id, add: [businessChannel.id] } })
  await linkSalesChannelsToApiKeyWorkflow(container).run({ input: { id: apiKeys[1].id, add: [consumerChannel.id] } })

  logger.info("Seeding vendors...")
  const vendors = await marketplace.createVendors(
    DEMO_VENDORS.map((v) => ({ ...v, status: "active" as const, supported_capabilities: [...v.supported_capabilities] }))
  )
  const vendorByCode = Object.fromEntries(vendors.map((v) => [v.code, v]))

  logger.info("Seeding products and vendor offers...")
  const products = await createDemoCatalogProducts(container, DEMO_PRODUCTS, {
    vendorByCode,
    shippingProfileId: shippingProfile.id,
    businessChannelId: businessChannel.id,
    consumerChannelId: consumerChannel.id,
    stockLocationId: stockLocation.id,
  })

  // Documented demo passwords only on a local database; anywhere else every demo login gets a random one.
  const passwords = demoPasswordPolicy()
  const demoLogin = (login: { email: string; password: string }) => ({
    email: login.email,
    password: passwords.passwordFor(login.email, login.password),
  })

  logger.info("Seeding vendor portal logins...")
  const cedar = vendorByCode.cedar
  const cedarAuth = await authModuleService.register("emailpass", {
    body: demoLogin(DEMO_VENDOR_LOGINS.cedar),
  } as any)
  if (!cedarAuth.success || !cedarAuth.authIdentity) {
    throw new Error(`Could not register vendor login ${DEMO_VENDOR_LOGINS.cedar.email}: ${cedarAuth.error}`)
  }
  await authModuleService.updateAuthIdentities({
    id: cedarAuth.authIdentity.id,
    app_metadata: { vendor_id: cedar.id },
  })

  // Northwind goes through the same self-service flow a real vendor uses.
  const northwindAuth = await authModuleService.register("emailpass", {
    body: demoLogin(DEMO_VENDOR_LOGINS.northwind),
  } as any)
  if (!northwindAuth.success || !northwindAuth.authIdentity) {
    throw new Error(`Could not register vendor login ${DEMO_VENDOR_LOGINS.northwind.email}: ${northwindAuth.error}`)
  }
  const { result: northwind } = await createVendorAccountWorkflow(container).run({
    input: { auth_identity_id: northwindAuth.authIdentity.id, vendor: DEMO_PENDING_VENDOR.vendor },
  })
  // Uploaded like any vendor upload: pending until the application is approved, stocked at Northwind's own location.
  await addVendorProducts(container, northwind, DEMO_PENDING_VENDOR.products, {
    address: { address_1: "", city: "Austin", province: "TX", postal_code: "78701", country_code: "US" },
  })

  logger.info("Seeding storefront brand...")
  await marketplace.createTenantConfigs(DEMO_TENANTS)

  logger.info("Seeding demo buyers...")
  const businessBuyerIds: string[] = []
  for (const buyer of DEMO_BUYERS) {
    const { success, authIdentity, error } = await authModuleService.register("emailpass", {
      body: demoLogin(buyer),
    } as any)
    if (!success || !authIdentity) {
      throw new Error(`Could not register demo buyer ${buyer.email}: ${error}`)
    }
    const { result: customer } = await createCustomerAccountWorkflow(container).run({
      input: {
        authIdentityId: authIdentity.id,
        customerData: {
          email: buyer.email,
          first_name: buyer.first_name,
          last_name: buyer.last_name,
          company_name: buyer.company_name,
        },
      },
    })
    if (buyer.company_name) businessBuyerIds.push(customer.id)
  }
  // The fixture's clinics buy in the Business channel, which requires verified businesses.
  const verifiedGroup = await ensureVerifiedBusinessGroup(container)
  await linkCustomersToCustomerGroupWorkflow(container).run({ input: { id: verifiedGroup.id, add: businessBuyerIds } })

  if (!passwords.local) {
    // Shown once on this console and never stored in clear text. The README passwords don't work here.
    logger.warn(
      [
        "Non-local database: the demo logins got generated passwords (shown only now):",
        ...passwords.generated.map((g) => `  ${g.email}  ${g.password}`),
      ].join("\n")
    )
  }

  logger.info(
    `Marketplace seed complete: ${vendors.length} active vendors + 1 pending application, ${products.length} products, ${DEMO_TENANTS.length} tenants, ${DEMO_BUYERS.length} buyers.`
  )
  return { region, businessChannel, consumerChannel, apiKeys, vendors, products, northwind }
}
