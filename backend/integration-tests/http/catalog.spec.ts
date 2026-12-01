import { medusaIntegrationTestRunner } from "@medusajs/test-utils"
import { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { CATALOG_EXT_MODULE } from "../../src/modules/catalog-ext"
import CatalogExtModuleService from "../../src/modules/catalog-ext/service"
import { MARKETPLACE_MODULE } from "../../src/modules/marketplace"
import MarketplaceModuleService from "../../src/modules/marketplace/service"
import { ensureIndiaMarket, IndiaMarket } from "../../src/scripts/nexamart/market"
import { DEMO_BUYERS, DEMO_VENDOR_LOGINS, seedMarketplace } from "../../src/scripts/seed-marketplace"
import { ensureGeneratedImage } from "../../src/workflows/marketplace/product-images"
import { createAdminHeaders, failed } from "./helpers"

jest.setTimeout(900 * 1000)

const LAPTOP = {
  title: "Zenbyte Creator 16",
  vendor_sku: "ZB-CR16",
  price: 49999,
  stock: 5,
  consumer: true,
  category_handle: "gaming-laptops",
  brand_slug: "zenbyte",
  attributes: { warranty_months: 12, ram_gb: 16 },
}

medusaIntegrationTestRunner({
  env: {},
  testSuite: ({ api, getContainer }) => {
    let container: MedusaContainer
    let seed: NonNullable<Awaited<ReturnType<typeof seedMarketplace>>>
    let market: IndiaMarket
    let admin: Awaited<ReturnType<typeof createAdminHeaders>>
    let cedar: Record<string, string>
    const keys = () => ({ business: { "x-publishable-api-key": seed.apiKeys[0].token }, consumer: { "x-publishable-api-key": seed.apiKeys[1].token } })

    /** Electronics › Laptops › Gaming Laptops with attributes, an 18% slab on Laptops, and two brands (one inactive). */
    async function setUpTaxonomy() {
      const category = async (name: string, handle: string, parent?: string) =>
        (await api.post("/admin/product-categories", { name, handle, is_active: true, is_internal: false, ...(parent ? { parent_category_id: parent } : {}) }, { headers: admin.headers })).data.product_category
      const electronics = await category("Electronics", "electronics")
      const laptops = await category("Laptops", "laptops", electronics.id)
      const gaming = await category("Gaming Laptops", "gaming-laptops", laptops.id)
      await api.post("/admin/marketplace/attribute-definitions", { category_id: electronics.id, key: "warranty_months", label: "Warranty", type: "number", unit: "months" }, { headers: admin.headers })
      await api.post("/admin/marketplace/attribute-definitions", { category_id: laptops.id, key: "ram_gb", label: "RAM", type: "number", unit: "GB", is_required: true, is_filterable: true }, { headers: admin.headers })
      await api.post(`/admin/marketplace/category-meta/${laptops.id}`, { gst_rate_bps: 1800, hsn_code: "8471" }, { headers: admin.headers })
      await api.post("/admin/marketplace/brands", { name: "Zenbyte", slug: "zenbyte" }, { headers: admin.headers })
      await api.post("/admin/marketplace/brands", { name: "Veda", slug: "veda" }, { headers: admin.headers })
      const { data: old } = await api.post("/admin/marketplace/brands", { name: "Old Mill", slug: "old-mill" }, { headers: admin.headers })
      await api.post(`/admin/marketplace/brands/${old.brand.id}`, { is_active: false }, { headers: admin.headers })
      return { electronics, laptops, gaming }
    }

    beforeEach(async () => {
      container = getContainer()
      seed = (await seedMarketplace(container))!
      market = await ensureIndiaMarket(container, { salesChannelIds: [seed.businessChannel.id, seed.consumerChannel.id] })
      admin = await createAdminHeaders(container, api, "catalog-admin")
      const { data } = await api.post("/auth/vendor/emailpass", DEMO_VENDOR_LOGINS.cedar)
      cedar = { authorization: `Bearer ${data.token}` }
    })

    const uploadLaptop = async (overrides: Record<string, unknown> = {}) =>
      (await api.post("/vendors/me/products", { products: [{ ...LAPTOP, ...overrides }] }, { headers: cedar })).data.products.find(
        (p: any) => p.vendor_sku === ((overrides.vendor_sku as string) ?? LAPTOP.vendor_sku)
      )
    const storeTitles = async (headers: Record<string, string>) =>
      (await api.get("/store/products?limit=200", { headers })).data.products.map((p: any) => p.title)

    it("manages taxonomy, validates uploads, moderates and serves extras, counts and images", async () => {
      const { laptops, gaming } = await setUpTaxonomy()

      // Admin rules: no ancestor key redefined, only the five GST slabs, unique brand slugs.
      const redefined = await failed(api.post("/admin/marketplace/attribute-definitions", { category_id: gaming.id, key: "ram_gb", label: "RAM", type: "number" }, { headers: admin.headers }))
      expect([redefined.status, redefined.data.code]).toEqual([409, "attribute_key_exists"])
      expect((await failed(api.post(`/admin/marketplace/category-meta/${laptops.id}`, { gst_rate_bps: 1500 }, { headers: admin.headers }))).status).toBe(400)
      expect((await api.get(`/admin/marketplace/category-meta/${gaming.id}`, { headers: admin.headers })).data.effective).toEqual(
        expect.objectContaining({ gst_rate_bps: 1800, hsn_code: "8471", source_category_id: laptops.id })
      )
      expect((await failed(api.post("/admin/marketplace/brands", { name: "Zenbyte 2", slug: "zenbyte" }, { headers: admin.headers }))).status).toBe(409)
      const { data: effective } = await api.get("/store/marketplace/categories/gaming-laptops/attributes", { headers: keys().consumer })
      expect(effective.attributes.map((a: any) => a.key)).toEqual(["warranty_months", "ram_gb"])

      // Upload validation: nothing is created when any check fails.
      const reasons = async (overrides: Record<string, unknown>) =>
        (await failed(api.post("/vendors/me/products", { products: [{ ...LAPTOP, ...overrides }] }, { headers: cedar }))).data.message
      expect(await reasons({ attributes: { warranty_months: 12 } })).toBe("ram_gb is required")
      expect(await reasons({ attributes: { warranty_months: 12, ram_gb: "sixteen" } })).toBe("ram_gb must be a number")
      expect(await reasons({ category_handle: "nope" })).toBe('Unknown category "nope"')
      expect(await reasons({ brand_slug: "old-mill" })).toBe('Brand "old-mill" doesn\'t exist or is inactive')
      const marketplace = container.resolve<MarketplaceModuleService>(MARKETPLACE_MODULE)
      expect(await marketplace.listVendorOffers({ vendor_sku: LAPTOP.vendor_sku })).toHaveLength(0)

      // A valid upload: pending, priced as entered in INR, typed by its category's slab, with a generated image.
      const created = await uploadLaptop()
      expect(created).toMatchObject({ moderation_status: "pending", product_status: "proposed", buyer_price: 49999, reference_price: 49999, currency_code: "inr", category: "Gaming Laptops", brand: "Zenbyte" })
      const query = container.resolve(ContainerRegistrationKeys.QUERY)
      const { data: [product] } = await query.graph({ entity: "product", fields: ["id", "handle", "thumbnail", "type.value", "vendor.code"], filters: { id: created.product_id } })
      expect(product).toMatchObject({ type: { value: "GST 18%" }, vendor: { code: "cedar" } })
      const image = await api.get(new URL(product.thumbnail!).pathname)
      expect([image.status, image.headers["content-type"]]).toEqual([200, expect.stringContaining("image/svg+xml")])

      expect(await storeTitles(keys().consumer)).not.toContain(LAPTOP.title)
      expect((await failed(api.get(`/store/marketplace/products/${product.handle}/extras`, { headers: keys().consumer }))).status).toBe(404)

      // Admin moderation.
      const { data: queue } = await api.get("/admin/marketplace/products/moderation?status=pending", { headers: admin.headers })
      expect(queue.moderation.map((m: any) => [m.product?.title, m.vendor?.code])).toContainEqual([LAPTOP.title, "cedar"])
      expect((await failed(api.post(`/admin/marketplace/products/${product.id}/moderation`, { decision: "reject" }, { headers: admin.headers }))).status).toBe(400)
      await api.post(`/admin/marketplace/products/${product.id}/moderation`, { decision: "approve" }, { headers: admin.headers })
      const twice = await failed(api.post(`/admin/marketplace/products/${product.id}/moderation`, { decision: "approve" }, { headers: admin.headers }))
      expect([twice.status, twice.data.code]).toEqual([409, "moderation_state"])

      expect(await storeTitles(keys().consumer)).toContain(LAPTOP.title)
      const { data: extras } = await api.get(`/store/marketplace/products/${product.handle}/extras`, { headers: keys().consumer })
      expect(extras).toEqual({
        brand: { name: "Zenbyte", slug: "zenbyte" },
        vendor: { name: "Cedar Wellness Goods", code: "cedar" },
        category_path: [{ name: "Electronics", handle: "electronics" }, { name: "Laptops", handle: "laptops" }, { name: "Gaming Laptops", handle: "gaming-laptops" }],
        specifications: [
          { key: "warranty_months", label: "Warranty", value: 12, unit: "months" },
          { key: "ram_gb", label: "RAM", value: 16, unit: "GB" },
        ],
      })
      expect(JSON.stringify(extras)).not.toMatch(/commission|payout|reference_price/)

      const { data: tree } = await api.get("/store/marketplace/categories", { headers: keys().consumer })
      const electronicsNode = tree.categories.find((c: any) => c.handle === "electronics")
      expect(electronicsNode.product_count).toBe(1)
      expect(electronicsNode.children[0]).toMatchObject({ handle: "laptops", product_count: 1, children: [expect.objectContaining({ handle: "gaming-laptops", product_count: 1 })] })
      expect((await api.get("/store/marketplace/brands", { headers: keys().consumer })).data.brands.map((b: any) => b.slug)).toEqual(["zenbyte"])
      expect((await failed(api.get("/store/marketplace/categories"))).status).toBe(400)

      const { data: priced } = await api.get(`/store/products?handle=${product.handle}&region_id=${market.region.id}&fields=*variants.calculated_price`, { headers: keys().consumer })
      expect(priced.products[0].variants[0].calculated_price).toMatchObject({ calculated_amount: 49999, currency_code: "inr" })

      // Generated images are reused by key.
      const a = await ensureGeneratedImage(container, { key: "nx-test-key", title: "Tom & Jerry <Deluxe>", category: "Toys" })
      const b = await ensureGeneratedImage(container, { key: "nx-test-key", title: "Tom & Jerry <Deluxe>", category: "Toys" })
      expect([a.created, b.created, b.url]).toEqual([true, false, a.url])
      expect(await container.resolve<CatalogExtModuleService>(CATALOG_EXT_MODULE).listGeneratedImages({ key: "nx-test-key" })).toHaveLength(1)
    })

    it("keeps price edits live, sends moderated edits back to review, and locks other vendors and suspended vendors out", async () => {
      await setUpTaxonomy()
      const created = await uploadLaptop()
      await api.post(`/admin/marketplace/products/${created.product_id}/moderation`, { decision: "approve" }, { headers: admin.headers })

      const { data: priced } = await api.post(`/vendors/me/products/${created.offer_id}`, { price: 1250 }, { headers: cedar })
      expect(priced).toMatchObject({ review_required: false, product: { moderation_status: "approved", buyer_price: 1250, reference_price: 1250 } })
      expect(await storeTitles(keys().consumer)).toContain(LAPTOP.title)

      const { data: renamed } = await api.post(`/vendors/me/products/${created.offer_id}`, { title: "Zenbyte Creator 16 (2026)" }, { headers: cedar })
      expect(renamed).toMatchObject({ review_required: true, product: { moderation_status: "pending", product_status: "proposed" } })
      expect(await storeTitles(keys().consumer)).not.toContain("Zenbyte Creator 16 (2026)")

      await api.post(`/admin/marketplace/products/${created.product_id}/moderation`, { decision: "request_changes", reason: "Add the warranty card" }, { headers: admin.headers })
      const { data: resubmitted } = await api.post(`/vendors/me/products/${created.offer_id}/submit`, {}, { headers: cedar })
      expect(resubmitted.product.moderation_status).toBe("pending")
      expect((await failed(api.post(`/vendors/me/products/${created.offer_id}/submit`, {}, { headers: cedar }))).status).toBe(409)

      const { data: nw } = await api.post("/auth/vendor/emailpass", DEMO_VENDOR_LOGINS.northwind)
      const other = await failed(api.post(`/vendors/me/products/${created.offer_id}`, { price: 1 }, { headers: { authorization: `Bearer ${nw.token}` } }))
      expect(other.status).toBe(404)

      const marketplace = container.resolve<MarketplaceModuleService>(MARKETPLACE_MODULE)
      const [cedarVendor] = await marketplace.listVendors({ code: "cedar" })
      await marketplace.updateVendors({ id: cedarVendor.id, status: "suspended" })
      const locked = await failed(api.post(`/vendors/me/products/${created.offer_id}`, { price: 999 }, { headers: cedar }))
      expect([locked.status, locked.data.message]).toEqual([400, "Vendor is suspended; the catalog is locked"])
      expect(Number((await marketplace.listVendorOffers({ id: created.offer_id }))[0].reference_price)).toBe(1250)
    })

    it("re-reviews each moderated edit, hides the product until re-approved, and keeps price, stock and description edits live", async () => {
      await setUpTaxonomy()
      // Business channel only, so visibility is checked per storefront channel.
      const created = await uploadLaptop({ consumer: false })
      const approve = () => api.post(`/admin/marketplace/products/${created.product_id}/moderation`, { decision: "approve" }, { headers: admin.headers })
      const edit = (body: Record<string, unknown>) => api.post(`/vendors/me/products/${created.offer_id}`, body, { headers: cedar }).then((r) => r.data)
      const query = container.resolve(ContainerRegistrationKeys.QUERY)
      const { data: [{ handle }] } = await query.graph({ entity: "product", fields: ["handle"], filters: { id: created.product_id } })
      const listed = async (headers: Record<string, string>) => (await storeTitles(headers)).some((t: string) => t.startsWith("Zenbyte Creator"))
      const visibility = async () => ({
        business: await listed(keys().business),
        consumer: await listed(keys().consumer),
        extras: (await api.get(`/store/marketplace/products/${handle}/extras`, { headers: keys().business }).then((r) => r.status, (e) => e.response.status)),
      })

      expect(await visibility()).toEqual({ business: false, consumer: false, extras: 404 })
      await approve()
      expect(await visibility()).toEqual({ business: true, consumer: false, extras: 200 })

      // Price, stock, description and an unchanged title don't need review: the product stays approved and listed.
      for (const body of [{ price: 47999 }, { stock: 9 }, { description: "Now with a backlit keyboard." }, { title: LAPTOP.title }]) {
        const result = await edit(body)
        expect([body, result.review_required, result.product.moderation_status]).toEqual([body, false, "approved"])
        expect(await visibility()).toEqual({ business: true, consumer: false, extras: 200 })
      }
      const { data: priced } = await api.get(`/store/products?id=${created.product_id}&region_id=${market.region.id}&fields=*variants.calculated_price,+variants.inventory_quantity`, { headers: keys().business })
      expect(priced.products[0].variants[0]).toMatchObject({ inventory_quantity: 9, calculated_price: expect.objectContaining({ calculated_amount: 47999 }) })

      // Each moderated field sends the product back to review and out of the store; re-approval brings it back.
      for (const body of [
        { title: "Zenbyte Creator 16 Pro" },
        { category_handle: "laptops" },
        { brand_slug: "veda" },
        { attributes: { warranty_months: 24, ram_gb: 32 } },
      ]) {
        const result = await edit(body)
        expect([body, result.review_required, result.product.moderation_status, result.product.product_status]).toEqual([body, true, "pending", "proposed"])
        expect(await visibility()).toEqual({ business: false, consumer: false, extras: 404 })
        await approve()
        expect(await visibility()).toEqual({ business: true, consumer: false, extras: 200 })
      }

      const { data: extras } = await api.get(`/store/marketplace/products/${handle}/extras`, { headers: keys().business })
      expect(extras).toMatchObject({
        brand: { slug: "veda" },
        category_path: [{ handle: "electronics" }, { handle: "laptops" }],
        specifications: [
          { key: "warranty_months", value: 24 },
          { key: "ram_gb", value: 32 },
        ],
      })
      // An invalid moderated edit changes nothing, including the approval.
      const invalid = await failed(api.post(`/vendors/me/products/${created.offer_id}`, { attributes: { ram_gb: "lots" } }, { headers: cedar }))
      expect([invalid.status, invalid.data.message]).toEqual([400, "ram_gb must be a number"])
      expect(await visibility()).toEqual({ business: true, consumer: false, extras: 200 })
    })

    it("sells one stock pool in both channels: a Consumer order reduces what Business sees", async () => {
      await setUpTaxonomy()
      const created = await uploadLaptop()
      // Two admins approve at the same moment: one decision applies, the other gets 409 (not 500).
      const decide = () =>
        api.post(`/admin/marketplace/products/${created.product_id}/moderation`, { decision: "approve" }, { headers: admin.headers }).then(
          (r) => r.status,
          (e) => e.response.status
        )
      expect((await Promise.all([decide(), decide()])).sort()).toEqual([200, 409])
      const catalogExt = container.resolve<CatalogExtModuleService>(CATALOG_EXT_MODULE)
      expect((await catalogExt.listProductModerations({ product_id: created.product_id })).map((m) => m.status)).toEqual(["approved"])
      const query = container.resolve(ContainerRegistrationKeys.QUERY)
      const { data: [vendor] } = await query.graph({ entity: "vendor", fields: ["stock_location.id", "stock_location.sales_channels.id"], filters: { code: "cedar" } })
      expect((vendor as any).stock_location.sales_channels.map((s: any) => s.id).sort()).toEqual([seed.businessChannel.id, seed.consumerChannel.id].sort())

      const available = async (headers: Record<string, string>) =>
        (await api.get(`/store/products?id=${created.product_id}&fields=+variants.inventory_quantity`, { headers })).data.products[0].variants[0].inventory_quantity
      expect([await available(keys().business), await available(keys().consumer)]).toEqual([5, 5])

      const { data: login } = await api.post("/auth/customer/emailpass", { email: DEMO_BUYERS[2].email, password: DEMO_BUYERS[2].password })
      const headers = { ...keys().consumer, authorization: `Bearer ${login.token}` }
      const { data: { cart } } = await api.post("/store/carts", { region_id: market.region.id, email: DEMO_BUYERS[2].email }, { headers })
      await api.post(`/store/carts/${cart.id}/line-items`, { variant_id: created.variant_id, quantity: 2 }, { headers })
      await api.post(`/store/carts/${cart.id}`, { shipping_address: { first_name: "J", last_name: "R", address_1: "12 MG Road", city: "Bengaluru", province: "KA", postal_code: "560001", country_code: "in" } }, { headers })
      await api.post("/store/marketplace/checkout", { cart_id: cart.id, payment: { method: "cod" } }, { headers })

      expect([await available(keys().business), await available(keys().consumer)]).toEqual([3, 3])
      const { data: levels } = await query.graph({ entity: "product_variant", fields: ["inventory_items.inventory.location_levels.id"], filters: { id: created.variant_id } })
      expect((levels[0] as any).inventory_items[0].inventory.location_levels).toHaveLength(1)
    })
  },
})
