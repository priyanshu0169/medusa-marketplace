import { medusaIntegrationTestRunner } from "@medusajs/test-utils"
import { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { rebuildSearchIndex, reindexProducts } from "../../src/modules/catalog-search/indexer"
import { NEXAMART_DEMO_LOGINS, seedNexamart } from "../../src/scripts/nexamart/seed"
import { createAdminHeaders, failed } from "./helpers"

jest.setTimeout(1800 * 1000)

/** Phase 2 store APIs on the NexaMart small seed: search, suggestions, home, vendors, reviews, wishlist. */
medusaIntegrationTestRunner({
  env: {},
  testSuite: ({ api, getContainer }) => {
    let container: MedusaContainer
    let keys: { consumer: Record<string, string>; business: Record<string, string> }
    let channelIds: { consumer: string; business: string }
    const pg = () => container.resolve(ContainerRegistrationKeys.PG_CONNECTION) as any

    beforeEach(async () => {
      container = getContainer()
      await seedNexamart(container, { size: "small" })
      const { data: config } = await api.get("/marketplace/storefront-config")
      const channel = (code: string) => config.channels.find((c: any) => c.code === code)
      keys = {
        consumer: { "x-publishable-api-key": channel("consumer").publishable_key },
        business: { "x-publishable-api-key": channel("business").publishable_key },
      }
      channelIds = { consumer: channel("consumer").sales_channel_id, business: channel("business").sales_channel_id }
    })

    const search = (qs: string, headers = keys.consumer) => api.get(`/store/marketplace/search?${qs}`, { headers }).then((r) => r.data)
    const signIn = async (login: { email: string; password: string }, headers = keys.consumer) => {
      const { data } = await api.post("/auth/customer/emailpass", login)
      return { ...headers, authorization: `Bearer ${data.token}` }
    }

    it("searches with typo correction, fallback, facets, channel separation, sorting and pagination", async () => {
      const docs = (await pg().raw(`select count(*)::int n from product_search`)).rows[0].n
      expect(docs).toBeGreaterThan(30)

      // Typo correction against the catalog vocabulary.
      const cooker = await search("q=pressure%20coker")
      expect(cooker.query).toMatchObject({ corrected_query: "pressure cooker", mode: "and" })
      expect(cooker.products.length).toBeGreaterThan(0)
      expect(cooker.products.every((p: any) => /cooker/i.test(p.title) || /cooker/i.test(p.category?.name ?? ""))).toBe(true)

      // No product has every word: products with any word are returned instead of nothing.
      const partial = await search("q=kurta%20zzqx")
      expect(partial.query.mode).toBe("or")

      // Invalid parameters are refused, naming the parameter.
      for (const [qs, name] of [["limit=500", "limit"], ["sort=unknown", "sort"], ["price_min=abc", "price_min"]]) {
        const res = await failed(api.get(`/store/marketplace/search?${qs}`, { headers: keys.consumer }))
        expect([res.status, res.data.message]).toEqual([400, expect.stringMatching(new RegExp(`^${name}`))])
      }
      expect((await failed(api.get(`/store/marketplace/search`))).status).toBe(400)

      // Channel separation: a business-only product is never found with the Consumer key.
      const businessOnly = (
        await pg().raw(`select handle, title from product_search where not (channel_ids @> array[?]::text[]) limit 1`, [channelIds.consumer])
      ).rows[0]
      expect(businessOnly).toBeDefined()
      expect((await search(`handles=${businessOnly.handle}`, keys.business)).count).toBe(1)
      expect((await search(`handles=${businessOnly.handle}`)).count).toBe(0)
      const all = { consumer: (await search("limit=1")).count, business: (await search("limit=1", keys.business)).count }
      expect(all.business).toBeGreaterThan(all.consumer)

      // Facets leave out their own filter.
      const anyBrand = (await search("limit=1")).facets.brands[0].value
      const filtered = await search(`brand=${anyBrand}`)
      expect(filtered.products.every((p: any) => p.brand?.slug === anyBrand)).toBe(true)
      expect(filtered.facets.brands.length).toBeGreaterThan(1)
      const roots = (await search("limit=1")).facets.categories
      expect(roots.reduce((n: number, c: any) => n + c.count, 0)).toBe(all.consumer)

      // Sorting and pagination: price never decreases across pages, nothing repeats.
      const page1 = await search("sort=price_asc&limit=12&page=1")
      const page2 = await search("sort=price_asc&limit=12&page=2")
      const prices = [...page1.products, ...page2.products].map((p: any) => p.price.min)
      expect(prices).toEqual([...prices].sort((a, b) => a - b))
      const ids = [...page1.products, ...page2.products].map((p: any) => p.id)
      expect(new Set(ids).size).toBe(ids.length)
      expect(page1.pages).toBe(Math.ceil(all.consumer / 12))

      // Handles come back in the order asked for.
      const handles = page1.products.slice(0, 3).map((p: any) => p.handle).reverse()
      expect((await search(`handles=${handles.join(",")}`)).products.map((p: any) => p.handle)).toEqual(handles)

      // Cards carry no economics.
      expect(JSON.stringify(page1)).not.toMatch(/commission|payout|reference_price/)
    })

    it("suggests, builds the homepage, and shows active vendors only", async () => {
      const { data: s } = await api.get("/store/marketplace/search/suggestions?q=coo", { headers: keys.consumer })
      expect(s.terms.some((t: string) => t.startsWith("coo"))).toBe(true)
      expect(s.products.length + s.categories.length).toBeGreaterThan(0)
      expect((await api.get("/store/marketplace/search/suggestions?q=c", { headers: keys.consumer })).data).toEqual({ terms: [], products: [], categories: [] })

      const { data: home } = await api.get("/store/marketplace/home", { headers: keys.consumer })
      expect(home.featured_categories.length).toBeGreaterThan(0)
      expect(home.best_sellers.length).toBeGreaterThan(0)
      expect(home.new_arrivals.length).toBeGreaterThan(0)
      expect(home.featured_vendors.length).toBeGreaterThan(0)
      expect(JSON.stringify(home)).not.toMatch(/commission|payout|reference_price/)

      const { data: vendor } = await api.get("/store/marketplace/vendors/nx-ganesh-electronics", { headers: keys.consumer })
      expect(vendor.vendor).toMatchObject({ code: "nx-ganesh-electronics", name: "Ganesh Electronics", city: "Mumbai", state: "MH" })
      expect(vendor.vendor.product_count).toBeGreaterThan(0)
      expect(JSON.stringify(vendor)).not.toMatch(/commission|adapter|metadata|email/)
      expect((await failed(api.get("/store/marketplace/vendors/nx-coastal-fashion", { headers: keys.consumer }))).status).toBe(404)
      expect((await search("vendor=nx-coastal-fashion")).count).toBe(0)
    })

    it("keeps the read model fresh: price changes, rejection, full rebuild", async () => {
      const doc = (await pg().raw(`select product_id, handle, min_price from product_search where vendor_code = 'nx-ganesh-electronics' and variant_count = 1 limit 1`)).rows[0]
      const { data: vendorLogin } = await api.post("/auth/vendor/emailpass", NEXAMART_DEMO_LOGINS.vendor("nx-ganesh-electronics"))
      const vendor = { authorization: `Bearer ${vendorLogin.token}` }
      const { data: catalog } = await api.get("/vendors/me/products", { headers: vendor })
      const item = catalog.products.find((p: any) => p.product_id === doc.product_id)
      await api.post(`/vendors/me/products/${item.offer_id}`, { price: 4321 }, { headers: vendor })

      // The subscriber refreshes the product shortly after the update.
      let price = Number(doc.min_price)
      for (let i = 0; i < 40 && price !== 4321; i++) {
        await new Promise((r) => setTimeout(r, 500))
        price = (await search(`handles=${doc.handle}`)).products[0]?.price.min
      }
      expect(price).toBe(4321)

      // A rejected product leaves the read model.
      const admin = await createAdminHeaders(container, api, "search-admin")
      await api.post(`/vendors/me/products/${item.offer_id}`, { title: `${item.title} (edited)` }, { headers: vendor })
      await reindexProducts(container, [doc.product_id])
      expect((await search(`handles=${doc.handle}`)).count).toBe(0)
      await api.post(`/admin/marketplace/products/${doc.product_id}/moderation`, { decision: "approve" }, { headers: admin.headers })
      await reindexProducts(container, [doc.product_id])
      expect((await search(`handles=${doc.handle}`)).count).toBe(1)

      const report = await rebuildSearchIndex(container)
      expect(report).toMatchObject({ full: true, removed: 0 })
      expect(report.vocabulary).toBeGreaterThan(50)
      const dupes = (await pg().raw(`select handle from product_search group by handle having count(*) > 1`)).rows
      expect(dupes).toEqual([])
    })

    it("reviews: write once, verified purchase, edit, delete, moderation, ratings in search", async () => {
      const doc = (await pg().raw(`select handle, product_id from product_search where channel_ids @> array[?]::text[] and in_stock and available > 2 order by review_count, handle limit 1`, [channelIds.consumer])).rows[0]
      const route = `/store/marketplace/products/${doc.handle}/reviews`
      expect((await failed(api.post(route, { rating: 4 }, { headers: keys.consumer }))).status).toBe(401)

      const shopper = await signIn(NEXAMART_DEMO_LOGINS.shopper)
      for (const rating of [0, 6, 4.5]) expect((await failed(api.post(route, { rating }, { headers: shopper }))).status).toBe(400)
      const before = (await api.get(route, { headers: keys.consumer })).data.summary
      const created = await api.post(route, { rating: 5, title: "Lovely", body: "Great quality." }, { headers: shopper })
      expect(created.status).toBe(201)
      expect(created.data.review).toMatchObject({ rating: 5, title: "Lovely", author_name: "Asha R.", verified_purchase: false })
      const again = await failed(api.post(route, { rating: 3 }, { headers: shopper }))
      expect([again.status, again.data.code]).toEqual([409, "review_exists"])

      const { data: list } = await api.get(route, { headers: shopper })
      expect(list.summary.count).toBe(before.count + 1)
      expect(list.summary.distribution[5]).toBe(before.distribution[5] + 1)
      expect(list.mine).toMatchObject({ rating: 5, status: "published" })
      expect(list.reviews[0]).not.toHaveProperty("customer_id")
      expect((await search(`handles=${doc.handle}`)).products[0].review_count).toBe(before.count + 1)

      const edited = await api.patch(route, { rating: 4, body: "Still good." }, { headers: shopper })
      expect(edited.data.review).toMatchObject({ rating: 4, body: "Still good." })

      // Moderation: hiding removes it from the page and the ratings; restoring brings it back.
      const admin = await createAdminHeaders(container, api, "review-admin")
      expect((await failed(api.get("/admin/marketplace/reviews", { headers: shopper }))).status).toBe(401)
      const { data: queue } = await api.get("/admin/marketplace/reviews?status=published", { headers: admin.headers })
      const mine = queue.reviews.find((r: any) => r.id === created.data.review.id)
      expect(mine).toMatchObject({ customer_email: NEXAMART_DEMO_LOGINS.shopper.email, product: expect.objectContaining({ handle: doc.handle }) })
      await api.post(`/admin/marketplace/reviews/${mine.id}`, { status: "hidden" }, { headers: admin.headers })
      expect((await api.get(route, { headers: keys.consumer })).data.summary.count).toBe(before.count)
      expect((await search(`handles=${doc.handle}`)).products[0].review_count).toBe(before.count)
      await api.post(`/admin/marketplace/reviews/${mine.id}`, { status: "published" }, { headers: admin.headers })

      await api.delete(route, { headers: shopper })
      expect((await api.get(route, { headers: keys.consumer })).data.summary.count).toBe(before.count)

      // Verified purchase: a customer who ordered the product.
      const buyer = await signIn(NEXAMART_DEMO_LOGINS.shopper)
      const { data: config } = await api.get("/marketplace/storefront-config")
      const variantId = (await pg().raw(`select default_variant_id from product_search where handle = ?`, [doc.handle])).rows[0].default_variant_id
      const { data: { cart } } = await api.post("/store/carts", { region_id: config.region.id, email: NEXAMART_DEMO_LOGINS.shopper.email }, { headers: buyer })
      await api.post(`/store/carts/${cart.id}/line-items`, { variant_id: variantId, quantity: 1 }, { headers: buyer })
      await api.post(`/store/carts/${cart.id}`, { shipping_address: { first_name: "Asha", last_name: "Rao", address_1: "12 MG Road", city: "Bengaluru", province: "KA", postal_code: "560001", country_code: "in" } }, { headers: buyer })
      await api.post("/store/marketplace/checkout", { cart_id: cart.id, payment: { method: "cod" } }, { headers: buyer })
      const verified = await api.post(route, { rating: 5 }, { headers: buyer })
      expect(verified.data.review.verified_purchase).toBe(true)
    })

    it("wishlist: save once, newest first, unavailable products, remove, sign-in required", async () => {
      expect((await failed(api.get("/store/marketplace/wishlist", { headers: keys.consumer }))).status).toBe(401)
      const shopper = await signIn(NEXAMART_DEMO_LOGINS.shopper)
      const [a, b] = (await pg().raw(`select product_id from product_search where channel_ids @> array[?]::text[] order by handle limit 2`, [channelIds.consumer])).rows.map((r: any) => r.product_id)
      await api.post("/store/marketplace/wishlist", { product_id: a }, { headers: shopper })
      await api.post("/store/marketplace/wishlist", { product_id: b }, { headers: shopper })
      const { data } = await api.post("/store/marketplace/wishlist", { product_id: a }, { headers: shopper })
      expect(data.items.map((i: any) => i.product_id)).toEqual([b, a])
      expect(data.items[0]).toMatchObject({ available: true, product: expect.objectContaining({ price: expect.any(Object) }) })
      expect((await failed(api.post("/store/marketplace/wishlist", { product_id: "prod_missing" }, { headers: shopper }))).status).toBe(404)

      // Unpublished products stay listed as unavailable.
      await pg().raw(`update product set status = 'draft' where id = ?`, [b])
      await reindexProducts(container, [b])
      const { data: after } = await api.get("/store/marketplace/wishlist", { headers: shopper })
      expect(after.items.find((i: any) => i.product_id === b)).toMatchObject({ available: false })

      const { data: removed } = await api.delete(`/store/marketplace/wishlist?product_id=${a}`, { headers: shopper })
      expect(removed.items.map((i: any) => i.product_id)).toEqual([b])
    })
  },
})
