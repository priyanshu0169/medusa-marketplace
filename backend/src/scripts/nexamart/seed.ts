import { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import {
  createApiKeysWorkflow,
  createCustomerAccountWorkflow,
  createProductCategoriesWorkflow,
  createSalesChannelsWorkflow,
  linkSalesChannelsToApiKeyWorkflow,
  updateSalesChannelsWorkflow,
  updateStoresWorkflow,
} from "@medusajs/medusa/core-flows"
import { ModerationStatus } from "../../modules/catalog-ext/rules/moderation"
import { VENDOR_PORTAL_ADAPTER } from "../../modules/marketplace/adapters/vendor-portal-adapter"
import { addVendorProducts } from "../../workflows/marketplace/add-vendor-products"
import { loadCatalogContext } from "../../workflows/marketplace/catalog-context"
import { loadTaxonomy, resolveCatalogExt } from "../../workflows/marketplace/catalog-taxonomy"
import { resolveMarketplace } from "../../workflows/marketplace/utils"
import { ensureVerifiedBusinessGroup } from "../../workflows/marketplace/verified-business"
import { ensureVendorStockLocation } from "../../workflows/marketplace/vendor-stock-location"
import { demoPasswordPolicy } from "../demo-passwords"
import { INACTIVE_BRANDS, leafCategories, SEED_BRANDS } from "./data/catalog"
import { STATES } from "./data/geo"
import { SEED_VENDORS } from "./data/vendors"
import { categoriesInOrder, generateCustomers, generateProducts, GeneratedProduct, SeedSize } from "./generate"
import { ensureIndiaMarket } from "./market"
import { rebuildSearchIndex } from "../../modules/catalog-search/indexer"
import { seedGallery, seedReviews } from "./engagement-seed"
import { seedPhotos } from "./photos"

/**
 * The NexaMart India dataset (Phase 1): market setup, channels, taxonomy, brands, vendors with logins and stock
 * locations, products (with attributes, images, moderation states and stock), customers and business applications.
 *
 * Deterministic (generate.ts) and idempotent: every record is matched by a stable key (handle, slug, code, email or
 * metadata.seed_key) and only what is missing is created, so a rerun creates nothing and completes an interrupted run.
 * Refuses NODE_ENV=production before writing anything.
 */

type Counts = { created: number; existing: number; repaired: number }
export type SeedReport = Record<string, Counts>

const DEMO = { demo: true }
const BATCH = 20

/** Documented demo logins (local databases only; elsewhere the demo-password policy generates passwords). */
export const NEXAMART_DEMO_LOGINS = {
  shopper: { email: "asha.rao@example.in", password: "nexamart-shopper-1", first_name: "Asha", last_name: "Rao", company_name: null },
  business: { email: "purchase@ganesh-traders.example.in", password: "nexamart-business-1", first_name: "Vikram", last_name: "Patil", company_name: "Ganesh Traders" },
  pendingBusiness: { email: "accounts@kaveri-foods.example.in", password: "nexamart-business-2", first_name: "Revathi", last_name: "Iyer", company_name: "Kaveri Foods" },
  vendor: (code: string) => ({ email: `${code.replace(/^nx-/, "")}@sellers.example.in`, password: "nexamart-vendor-1" }),
}

export async function seedNexamart(
  container: MedusaContainer,
  { size = "small", log = () => {} }: { size?: SeedSize; log?: (message: string) => void } = {}
): Promise<SeedReport> {
  if (process.env.NODE_ENV === "production") {
    throw new Error("The NexaMart demo seed refuses to run with NODE_ENV=production.")
  }
  const report: SeedReport = {}
  const count = (kind: string, what: keyof Counts, n = 1) => {
    report[kind] ??= { created: 0, existing: 0, repaired: 0 }
    report[kind][what] += n
  }
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const marketplace = resolveMarketplace(container)
  const catalogExt = resolveCatalogExt(container)
  const passwords = demoPasswordPolicy()

  // 1. Channels and publishable keys, found by metadata.marketplace_channel.
  log("Channels and publishable keys…")
  const channelIds: Record<string, string> = {}
  const { data: channels } = await query.graph({ entity: "sales_channel", fields: ["id", "metadata", "publishable_api_keys.id", "publishable_api_keys.revoked_at"] })
  for (const [code, name, description] of [
    ["consumer", "Consumer (B2C)", "Shoppers across India"],
    ["business", "Business (B2B)", "Verified business buyers"],
  ] as const) {
    let channel: any = (channels as any[]).find((c) => c.metadata?.marketplace_channel === code)
    if (!channel) {
      const { result } = await createSalesChannelsWorkflow(container).run({
        input: { salesChannelsData: [{ name, description }] },
      })
      // The storefront maps its channel switch to sales channels through this metadata key.
      await updateSalesChannelsWorkflow(container).run({
        input: { selector: { id: result[0].id }, update: { metadata: { marketplace_channel: code, ...DEMO, seed_key: `nx:channel:${code}` } } },
      })
      channel = { ...result[0], publishable_api_keys: [] }
      count("channels", "created")
    } else count("channels", "existing")
    channelIds[code] = channel.id
    if (!(channel.publishable_api_keys ?? []).some((k: any) => !k.revoked_at)) {
      const { result: keys } = await createApiKeysWorkflow(container).run({
        input: { api_keys: [{ title: `${name} storefront`, type: "publishable", created_by: "" }] },
      })
      await linkSalesChannelsToApiKeyWorkflow(container).run({ input: { id: keys[0].id, add: [channel.id] } })
      count("publishable_keys", "created")
    } else count("publishable_keys", "existing")
  }

  // 2. India market: region, INR, GST, delivery, COD, default region.
  log("India market…")
  const market = await ensureIndiaMarket(container, { salesChannelIds: [channelIds.business, channelIds.consumer] })
  for (const status of Object.values(market.report)) count("market", status === "created" ? "created" : status === "repaired" ? "repaired" : "existing")
  const storeModule = container.resolve(Modules.STORE)
  const [store] = await storeModule.listStores()
  if (!store.default_location_id || !store.default_sales_channel_id) {
    await updateStoresWorkflow(container).run({
      input: {
        selector: { id: store.id },
        update: {
          ...(store.default_location_id ? {} : { default_location_id: market.deliveryLocationId }),
          ...(store.default_sales_channel_id ? {} : { default_sales_channel_id: channelIds.consumer }),
        },
      },
    })
    count("store", "repaired")
  }

  // 3. Storefront brand: NexaMart is the default tenant.
  const tenants = await marketplace.listTenantConfigs()
  const nexamart = tenants.find((t) => t.slug === "nexamart")
  if (!nexamart) {
    await marketplace.createTenantConfigs({
      slug: "nexamart",
      name: "NexaMart",
      tagline: "India's marketplace of independent sellers.",
      logo_text: "NEXAMART",
      primary_color: "#0f4c5c",
      accent_color: "#f4a259",
      enabled_channels: ["consumer", "business"],
      default_channel: "consumer",
      is_default: true,
    })
    count("tenants", "created")
  } else count("tenants", "existing")
  const otherDefaults = tenants.filter((t) => t.slug !== "nexamart" && t.is_default)
  if (otherDefaults.length || (nexamart && !nexamart.is_default)) {
    await marketplace.updateTenantConfigs([
      ...otherDefaults.map((t) => ({ id: t.id, is_default: false })),
      ...(nexamart && !nexamart.is_default ? [{ id: nexamart.id, is_default: true }] : []),
    ])
    count("tenants", "repaired")
  }

  // 4. Taxonomy: categories (parents first), category metadata, attribute definitions, brands.
  log("Categories, attributes and brands…")
  const productModule = container.resolve(Modules.PRODUCT)
  const existingCategories = await productModule.listProductCategories({}, { select: ["id", "handle"], take: 5000 })
  const categoryId = new Map(existingCategories.map((c) => [c.handle, c.id]))
  for (const { node, parent, rank } of categoriesInOrder()) {
    if (categoryId.has(node.handle)) {
      count("categories", "existing")
      continue
    }
    const { result } = await createProductCategoriesWorkflow(container).run({
      input: {
        product_categories: [
          {
            name: node.name,
            handle: node.handle,
            parent_category_id: parent ? categoryId.get(parent)! : null,
            rank,
            is_active: true,
            is_internal: false,
            metadata: { ...DEMO, seed_key: `nx:category:${node.handle}` },
          },
        ],
      },
    })
    categoryId.set(node.handle, result[0].id)
    count("categories", "created")
  }

  const metas = new Map((await catalogExt.listCategoryMetas({}, { take: 5000 })).map((m) => [m.category_id, m]))
  const definitions = await catalogExt.listAttributeDefinitions({}, { take: 5000 })
  for (const { node } of categoriesInOrder()) {
    const id = categoryId.get(node.handle)!
    if (node.hsn || node.gst !== undefined || node.featured) {
      if (metas.has(id)) count("category_meta", "existing")
      else {
        await catalogExt.createCategoryMetas({ category_id: id, hsn_code: node.hsn ?? null, ...(node.gst !== undefined ? { gst_rate_bps: node.gst } : {}), is_featured: Boolean(node.featured) })
        count("category_meta", "created")
      }
    }
    const missing = (node.attrs ?? []).filter((a) => !definitions.some((d) => d.category_id === id && d.key === a.key))
    count("attribute_definitions", "existing", (node.attrs ?? []).length - missing.length)
    if (missing.length) {
      await catalogExt.createAttributeDefinitions(
        missing.map((a) => ({
          category_id: id,
          key: a.key,
          label: a.label,
          type: a.type,
          unit: a.unit ?? null,
          options: a.type === "enum" ? a.options ?? [] : null,
          is_required: Boolean(a.required),
          is_filterable: Boolean(a.filterable),
          sort: (node.attrs ?? []).indexOf(a),
        })) as any
      )
      count("attribute_definitions", "created", missing.length)
    }
  }

  const brandSlugs = new Set((await catalogExt.listBrands({}, { take: 5000 })).map((b) => b.slug))
  const newBrands = SEED_BRANDS.filter((b) => !brandSlugs.has(b.slug))
  count("brands", "existing", SEED_BRANDS.length - newBrands.length)
  if (newBrands.length) {
    await catalogExt.createBrands(
      newBrands.map((b) => ({ ...b, is_active: !INACTIVE_BRANDS.has(b.slug), metadata: { ...DEMO, seed_key: `nx:brand:${b.slug}` } }))
    )
    count("brands", "created", newBrands.length)
  }

  // 5. Vendors with logins and stock locations.
  log("Vendors…")
  const authModule = container.resolve(Modules.AUTH)
  const vendorsByCode = new Map((await marketplace.listVendors({ code: SEED_VENDORS.map((v) => v.code) })).map((v) => [v.code, v]))
  for (const sv of SEED_VENDORS) {
    const state = STATES.find((s) => s.code === sv.state)!
    const city = state.cities.find((c) => c.name === sv.city) ?? state.cities[0]
    const login = NEXAMART_DEMO_LOGINS.vendor(sv.code)
    let vendor = vendorsByCode.get(sv.code)
    if (!vendor) {
      vendor = await marketplace.createVendors({
        code: sv.code,
        name: sv.name,
        status: sv.status,
        contact_name: sv.contact,
        email: login.email,
        phone: `+91 98${String(100000 + SEED_VENDORS.indexOf(sv) * 7919).padStart(8, "0").slice(0, 8)}`,
        description: `${sv.description} Synthetic demo seller.`,
        review_note: sv.note ?? null,
        reviewed_at: sv.status === "onboarding" ? null : new Date("2026-10-01T09:00:00Z"),
        adapter_type: VENDOR_PORTAL_ADAPTER,
        integration_type: "Vendor portal (manual accept/reject)",
        supported_capabilities: ["portal_orders", "catalog_upload", "inventory"],
        commission_rate: 0.1,
        adapter_config: {},
        metadata: { ...DEMO, seed_key: `nx:vendor:${sv.code}`, city: city.name, state: sv.state },
      })
      vendorsByCode.set(sv.code, vendor)
      count("vendors", "created")
    } else count("vendors", "existing")

    const [identity] = await authModule.listProviderIdentities({ entity_id: login.email, provider: "emailpass" })
    if (!identity) {
      const registered = await authModule.register("emailpass", { body: { email: login.email, password: passwords.passwordFor(login.email, login.password) } } as any)
      if (!registered.success || !registered.authIdentity) throw new Error(`Could not register vendor login ${login.email}: ${registered.error}`)
      await authModule.updateAuthIdentities({ id: registered.authIdentity.id, app_metadata: { vendor_id: vendor.id } })
      count("vendor_logins", "created")
    } else count("vendor_logins", "existing")

    const location = await ensureVendorStockLocation(container, vendor, {
      salesChannelIds: [channelIds.business, channelIds.consumer],
      address: { address_1: `Plot ${10 + SEED_VENDORS.indexOf(sv)}, Industrial Area`, city: city.name, province: sv.state, postal_code: `${city.pin}01`, country_code: "IN" },
    })
    count("vendor_locations", location.created ? "created" : "existing")
  }

  // 6. Products through the same path as vendor uploads (taxonomy validation, images, offers, stock, moderation).
  log("Products…")
  const products = generateProducts(size)
  const { data: existingProducts } = await query.graph({ entity: "product", fields: ["handle"], filters: { handle: products.map((p) => p.handle) } })
  const existingHandles = new Set((existingProducts as any[]).map((p) => p.handle))
  count("products", "existing", existingHandles.size)
  const todo = products.filter((p) => !existingHandles.has(p.handle))
  const context = { ...(await loadCatalogContext(container)), currencyCode: "inr" }
  const taxonomy = await loadTaxonomy(container)
  const byVendor = new Map<string, GeneratedProduct[]>()
  for (const p of todo) byVendor.set(p.vendor_code, [...(byVendor.get(p.vendor_code) ?? []), p])
  let done = 0
  for (const [code, rows] of byVendor) {
    const vendor = vendorsByCode.get(code)!
    for (let i = 0; i < rows.length; i += BATCH) {
      const batch = rows.slice(i, i + BATCH)
      await addVendorProducts(
        container,
        vendor,
        batch.map((p) => ({
          title: p.title,
          description: p.description,
          vendor_sku: p.variants[0].vendor_sku,
          price: p.variants[0].price,
          stock: p.variants[0].stock,
          consumer: p.consumer,
          category_handle: p.category_handle,
          brand_slug: p.brand_slug,
          attributes: p.attributes,
          options: [p.option],
          variants: p.variants,
          handle: p.handle,
          metadata: { ...DEMO, seed_key: p.seed_key },
        })),
        { moderation: batch.map((p) => p.moderation as ModerationStatus), context, taxonomy, allowBackorder: false }
      )
      done += batch.length
      count("products", "created", batch.length)
      log(`  ${done}/${todo.length} products`)
    }
  }
  // Decision reasons for the seeded rejections and change requests.
  const reasons: Record<string, string> = { rejected: "Images don't show the actual product", changes_requested: "Add the warranty and care details" }
  const toExplain = (await catalogExt.listProductModerations({ status: ["rejected", "changes_requested"] as any, reason: null }, { take: 5000 })).filter(
    (m) => m.vendor_id && [...vendorsByCode.values()].some((v) => v.id === m.vendor_id)
  )
  if (toExplain.length) {
    await catalogExt.updateProductModerations(toExplain.map((m) => ({ id: m.id, reason: reasons[m.status] })))
    count("moderation_reasons", "repaired", toExplain.length)
  }

  // 7. Customers (no logins) and business applications.
  log("Customers and business applications…")
  const customerModule = container.resolve(Modules.CUSTOMER)
  const generated = generateCustomers(size)
  const existingCustomers = new Map(
    // Includes the demo-login customers, so a rerun also checks their applications and group membership.
    (
      await customerModule.listCustomers(
        {
          email: [
            ...generated.map((c) => c.email),
            NEXAMART_DEMO_LOGINS.shopper.email,
            NEXAMART_DEMO_LOGINS.business.email,
            NEXAMART_DEMO_LOGINS.pendingBusiness.email,
          ],
        },
        { take: 10000 }
      )
    ).map((c) => [c.email, c])
  )
  const newCustomers = generated.filter((c) => !existingCustomers.has(c.email))
  count("customers", "existing", generated.length - newCustomers.length)
  for (let i = 0; i < newCustomers.length; i += 100) {
    const created = await customerModule.createCustomers(
      newCustomers.slice(i, i + 100).map((c) => ({
        email: c.email,
        first_name: c.first_name,
        last_name: c.last_name,
        phone: c.phone,
        company_name: c.company_name,
        metadata: { ...DEMO, seed_key: c.seed_key },
        addresses: [{ ...c.address, first_name: c.first_name, last_name: c.last_name, company: c.company_name, is_default_shipping: true, is_default_billing: true }],
      }))
    )
    created.forEach((c) => existingCustomers.set(c.email, c))
    count("customers", "created", created.length)
  }

  // 8. Demo shoppers with logins: a consumer, a verified business and a business awaiting review.
  for (const demo of [NEXAMART_DEMO_LOGINS.shopper, NEXAMART_DEMO_LOGINS.business, NEXAMART_DEMO_LOGINS.pendingBusiness]) {
    const [identity] = await authModule.listProviderIdentities({ entity_id: demo.email, provider: "emailpass" })
    if (identity) {
      count("shopper_logins", "existing")
      continue
    }
    const registered = await authModule.register("emailpass", { body: { email: demo.email, password: passwords.passwordFor(demo.email, demo.password) } } as any)
    if (!registered.success || !registered.authIdentity) throw new Error(`Could not register ${demo.email}: ${registered.error}`)
    const { result: customer } = await createCustomerAccountWorkflow(container).run({
      input: {
        authIdentityId: registered.authIdentity.id,
        customerData: {
          email: demo.email,
          first_name: demo.first_name,
          last_name: demo.last_name,
          company_name: demo.company_name ?? undefined,
          metadata: { ...DEMO, seed_key: `nx:demo-login:${demo.email}` },
        },
      },
    })
    existingCustomers.set(demo.email, customer as any)
    count("shopper_logins", "created")
  }

  const applications = [
    ...generated.filter((c) => c.application).map((c) => ({ email: c.email, ...c.application! })),
    { email: NEXAMART_DEMO_LOGINS.business.email, legal_name: "Ganesh Traders", gstin: "27AAPFU0939F1ZV", state: "MH", status: "approved" as const, note: null },
    { email: NEXAMART_DEMO_LOGINS.pendingBusiness.email, legal_name: "Kaveri Foods", gstin: "29AAPFU0939F1ZR", state: "KA", status: "pending" as const, note: null },
  ]
  const group = await ensureVerifiedBusinessGroup(container)
  const { data: members } = await query.graph({ entity: "customer_group", fields: ["customers.id"], filters: { id: group.id } })
  const memberIds = new Set(((members[0] as any)?.customers ?? []).map((c: any) => c.id))
  for (const app of applications) {
    const customer = existingCustomers.get(app.email)
    if (!customer) continue
    const [existing] = await marketplace.listBusinessVerifications({ customer_id: customer.id })
    if (existing) count("business_applications", "existing")
    else {
      await marketplace.createBusinessVerifications({
        customer_id: customer.id,
        legal_name: app.legal_name,
        gstin: app.gstin,
        state_code: app.gstin.slice(0, 2),
        status: app.status,
        note: app.note,
        reviewed_at: app.status === "pending" ? null : new Date("2026-10-15T10:00:00Z"),
      })
      count("business_applications", "created")
    }
    if (app.status === "approved" && !memberIds.has(customer.id)) {
      await customerModule.addCustomerToGroup({ customer_id: customer.id, customer_group_id: group.id })
      memberIds.add(customer.id)
      count("verified_businesses", "created")
    }
  }

  // Phase 2: product galleries (detail and lifestyle views) and demo reviews.
  log("Gallery images and reviews…")
  // Catalog photography first; generated gallery views only for products without photos.
  await seedPhotos(container, size, count, new Map(leafCategories().map((l) => [l.handle, l.template!.models.length])))
  await seedGallery(container, size, count)
  await seedReviews(container, size, count)

  // The storefront lists products from the search read model: rebuild it with everything seeded.
  log("Search index…")
  const search = await rebuildSearchIndex(container)
  count("search_documents", "existing", search.indexed)

  if (!passwords.local && passwords.generated.length) {
    log(["Non-local database: demo logins got generated passwords (shown only now):", ...passwords.generated.map((g) => `  ${g.email}  ${g.password}`)].join("\n"))
  }
  return report
}
