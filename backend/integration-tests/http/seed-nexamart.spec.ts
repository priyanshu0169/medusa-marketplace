import { medusaIntegrationTestRunner } from "@medusajs/test-utils"
import { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { CATALOG_EXT_MODULE } from "../../src/modules/catalog-ext"
import CatalogExtModuleService from "../../src/modules/catalog-ext/service"
import { MARKETPLACE_MODULE } from "../../src/modules/marketplace"
import MarketplaceModuleService from "../../src/modules/marketplace/service"
import { backfillVendorOwnership } from "../../src/scripts/nexamart/backfill-ownership"
import { generateProducts, SIZES } from "../../src/scripts/nexamart/generate"
import { restoreUsdDemo, retireUsdDemo } from "../../src/scripts/nexamart/retire-usd"
import { NEXAMART_DEMO_LOGINS, seedNexamart } from "../../src/scripts/nexamart/seed"
import { DEMO_BUYERS, seedMarketplace } from "../../src/scripts/seed-marketplace"

jest.setTimeout(1800 * 1000)

medusaIntegrationTestRunner({
  env: {},
  testSuite: ({ api, getContainer }) => {
    let container: MedusaContainer
    beforeEach(() => {
      container = getContainer()
    })

    it("seeds the small India dataset completely, labelled, and creates nothing on a second run", async () => {
      const saved = process.env.NODE_ENV
      process.env.NODE_ENV = "production"
      try {
        await expect(seedNexamart(container, { size: "small" })).rejects.toThrow(/refuses to run with NODE_ENV=production/)
      } finally {
        process.env.NODE_ENV = saved
      }
      const marketplace = container.resolve<MarketplaceModuleService>(MARKETPLACE_MODULE)
      expect(await marketplace.listVendors()).toHaveLength(0)

      const first = await seedNexamart(container, { size: "small" })
      expect(first.products.created).toBe(SIZES.small.products)
      expect(first.vendors.created).toBe(15)
      expect(first.customers.created).toBe(SIZES.small.customers)

      const second = await seedNexamart(container, { size: "small" })
      for (const [kind, c] of Object.entries(second)) expect([kind, c.created]).toEqual([kind, 0])
      expect(second.products.existing).toBe(SIZES.small.products)

      const query = container.resolve(ContainerRegistrationKeys.QUERY)
      const handles = generateProducts("small").map((p) => p.handle)
      const { data: products } = await query.graph({
        entity: "product",
        fields: ["id", "status", "thumbnail", "metadata", "categories.id", "brand.id", "vendor.id", "type.value", "variants.prices.currency_code"],
        filters: { handle: handles },
      })
      expect(products).toHaveLength(SIZES.small.products)
      for (const p of products as any[]) {
        expect(p.metadata).toMatchObject({ demo: true, seed_key: expect.stringMatching(/^nx:product:/) })
        expect([p.categories.length, Boolean(p.brand), Boolean(p.vendor), Boolean(p.thumbnail), p.type?.value]).toEqual([1, true, true, true, expect.stringMatching(/^GST \d+%$/)])
        expect(p.variants.every((v: any) => v.prices.every((pr: any) => pr.currency_code === "inr"))).toBe(true)
      }
      const catalogExt = container.resolve<CatalogExtModuleService>(CATALOG_EXT_MODULE)
      const values = await catalogExt.listProductAttributeValues({ product_id: (products as any[]).map((p) => p.id) }, { take: 10000 })
      expect(new Set(values.map((v) => v.product_id)).size).toBe(SIZES.small.products)
      const moderation = await catalogExt.listProductModerations({ product_id: (products as any[]).map((p) => p.id) }, { take: 1000 })
      expect(new Set(moderation.map((m) => m.status))).toContain("approved")
      expect(new Set(moderation.map((m) => m.status))).toContain("pending")

      const vendors = await marketplace.listVendors()
      expect(vendors.every((v) => (v.metadata as any)?.demo === true && (v.metadata as any)?.seed_key)).toBe(true)
      const customers = await container.resolve(Modules.CUSTOMER).listCustomers({}, { take: 1000 })
      expect(customers.every((c) => (c.metadata as any)?.demo === true && (c.metadata as any)?.seed_key)).toBe(true)
      expect(customers.every((c) => c.email.endsWith("example.in"))).toBe(true)

      // The storefront bootstraps in INR with the NexaMart brand, and approved products are listed.
      const { data: config } = await api.get("/marketplace/storefront-config")
      expect(config.region.currency_code).toBe("inr")
      expect(config.tenants.find((t: any) => t.is_default).slug).toBe("nexamart")
      expect(config.channels.map((c: any) => c.code).sort()).toEqual(["business", "consumer"])
      const consumerKey = config.channels.find((c: any) => c.code === "consumer").publishable_key
      const { data: listed } = await api.get("/store/products?limit=200", { headers: { "x-publishable-api-key": consumerKey } })
      const approvedConsumer = generateProducts("small").filter((p) => p.moderation === "approved" && p.consumer).length
      expect(listed.products).toHaveLength(approvedConsumer)
      const { data: tree } = await api.get("/store/marketplace/categories", { headers: { "x-publishable-api-key": consumerKey } })
      expect(tree.categories.reduce((n: number, c: any) => n + c.product_count, 0)).toBe(approvedConsumer)

      // Demo logins: the verified business can see its status; vendors can sign in.
      const { data: login } = await api.post("/auth/customer/emailpass", { email: NEXAMART_DEMO_LOGINS.business.email, password: NEXAMART_DEMO_LOGINS.business.password })
      const { data: verification } = await api.get("/store/marketplace/business-verification", {
        headers: { authorization: `Bearer ${login.token}`, "x-publishable-api-key": consumerKey },
      })
      expect(verification).toMatchObject({ verified: true, application: { status: "approved" } })
      const vendorLogin = await api.post("/auth/vendor/emailpass", NEXAMART_DEMO_LOGINS.vendor("nx-ganesh-electronics"))
      expect(vendorLogin.data.token).toEqual(expect.any(String))
    })

    it("backfills legacy data, then retires the USD demo without deleting anything", async () => {
      const legacy = (await seedMarketplace(container))!
      const query = container.resolve(ContainerRegistrationKeys.QUERY)

      // One legacy order, to show retirement keeps orders.
      const { data: login } = await api.post("/auth/customer/emailpass", { email: DEMO_BUYERS[0].email, password: DEMO_BUYERS[0].password })
      const headers = { "x-publishable-api-key": legacy.apiKeys[0].token, authorization: `Bearer ${login.token}` }
      const { data: { cart } } = await api.post("/store/carts", { region_id: legacy.region.id, email: DEMO_BUYERS[0].email }, { headers })
      const variantId = legacy.products.flatMap((p) => p.variants).find((v) => v.sku === "MKT-APX-GLV-100")!.id
      await api.post(`/store/carts/${cart.id}/line-items`, { variant_id: variantId, quantity: 1 }, { headers })
      await api.post(`/store/carts/${cart.id}`, { shipping_address: { first_name: "M", last_name: "L", address_1: "1 Test St", city: "Austin", postal_code: "78701", country_code: "us" } }, { headers })
      await api.post("/store/marketplace/checkout", { cart_id: cart.id }, { headers })

      const first = await backfillVendorOwnership(container)
      expect(first.owner_links).toBeGreaterThanOrEqual(legacy.products.length)
      expect(await backfillVendorOwnership(container)).toEqual({ owner_links: 0, locations: 0, moderation_records: 0 })
      const { data: vendors } = await query.graph({ entity: "vendor", fields: ["code", "stock_location.id"] })
      expect((vendors as any[]).every((v) => v.stock_location?.id)).toBe(true)
      const { data: owned } = await query.graph({ entity: "product", fields: ["id", "vendor.id"], filters: { id: legacy.products.map((p) => p.id) } })
      expect((owned as any[]).every((p) => p.vendor?.id)).toBe(true)

      await seedNexamart(container, { size: "small" })
      const statusBefore = async () => {
        const { data } = await query.graph({ entity: "product", fields: ["id", "status"], filters: { id: legacy.products.map((p) => p.id) } })
        return Object.fromEntries((data as any[]).map((p) => [p.id, p.status]))
      }
      const before = await statusBefore()
      const retired = await retireUsdDemo(container)
      expect(retired.products).toBeGreaterThanOrEqual(legacy.products.length)
      expect(retired.regions).toBe(1)
      expect(await retireUsdDemo(container)).toMatchObject({ products: 0, offers: 0, regions: 0 })

      const { data: products } = await api.get("/store/products?limit=200", { headers: { "x-publishable-api-key": legacy.apiKeys[0].token } })
      const legacyTitles = new Set(legacy.products.map((p) => p.title))
      expect(products.products.filter((p: any) => legacyTitles.has(p.title))).toEqual([])
      const { data: orders } = await query.graph({ entity: "order", fields: ["id"] })
      expect(orders).toHaveLength(1)
      const { data: config } = await api.get("/marketplace/storefront-config")
      expect(config.region.currency_code).toBe("inr")
      const nexamartListed = (await api.get("/store/products?limit=200", { headers: { "x-publishable-api-key": legacy.apiKeys[0].token } })).data.products.length

      // Undo restores every product's previous status and its offers; a second undo changes nothing.
      const restored = await restoreUsdDemo(container)
      expect(restored).toMatchObject({ products: retired.products, regions: 1 })
      expect(await statusBefore()).toEqual(before)
      const { data: offers } = await query.graph({ entity: "vendor_offer", fields: ["active"], filters: { vendor_id: legacy.vendors.map((v) => v.id) } })
      expect((offers as any[]).every((o) => o.active)).toBe(true)
      const { data: marks } = await query.graph({ entity: "product", fields: ["metadata"], filters: { id: legacy.products.map((p) => p.id) } })
      expect((marks as any[]).some((p) => p.metadata?.retired)).toBe(false)
      const { data: afterUndo } = await api.get("/store/products?limit=200", { headers: { "x-publishable-api-key": legacy.apiKeys[0].token } })
      expect(afterUndo.products.filter((p: any) => legacyTitles.has(p.title)).length).toBe(Object.values(before).filter((s) => s === "published").length)
      expect(afterUndo.products.length).toBeGreaterThan(nexamartListed)
      expect(await restoreUsdDemo(container)).toMatchObject({ products: 0, offers: 0, regions: 0 })
    })
  },
})
