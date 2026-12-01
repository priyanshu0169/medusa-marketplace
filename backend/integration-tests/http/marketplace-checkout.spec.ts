import { medusaIntegrationTestRunner } from "@medusajs/test-utils"
import { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { MARKETPLACE_MODULE } from "../../src/modules/marketplace"
import MarketplaceModuleService from "../../src/modules/marketplace/service"
import { MOCK_VENDOR_MODULE } from "../../src/modules/mock-vendor"
import MockVendorModuleService from "../../src/modules/mock-vendor/service"
import { DEMO_BUYERS, DEMO_VENDOR_LOGINS, seedMarketplace } from "../../src/scripts/seed-marketplace"
import { addVariantDemoProducts } from "../../src/scripts/seed-variant-products"
import { loadMarketplaceOrderView } from "../../src/api/utils/marketplace-order-view"
import { reviewVendorWorkflow } from "../../src/workflows/marketplace/review-vendor"
import { retryVendorSuborderWorkflow } from "../../src/workflows/marketplace/retry-vendor-suborder"
import { routeOrderToVendorsWorkflow } from "../../src/workflows/marketplace/route-order-to-vendors"

// Booting the test app runs every migration on a fresh database; on slow disks that alone exceeds 3 minutes.
jest.setTimeout(600 * 1000)

medusaIntegrationTestRunner({
  env: {},
  testSuite: ({ api, getContainer }) => {
    let container: MedusaContainer
    let seed: NonNullable<Awaited<ReturnType<typeof seedMarketplace>>>
    let headers: Record<string, string>
    let variantBySku: Record<string, string>

    beforeEach(async () => {
      container = getContainer()
      seed = (await seedMarketplace(container))!

      const buyer = DEMO_BUYERS[0]
      const { data } = await api.post("/auth/customer/emailpass", { email: buyer.email, password: buyer.password })
      headers = {
        "x-publishable-api-key": seed.apiKeys[0].token, // Business channel
        authorization: `Bearer ${data.token}`,
      }
      variantBySku = Object.fromEntries(
        seed.products.flatMap((p) => p.variants.map((v) => [v.sku!.replace("MKT-", ""), v.id]))
      )
    })

    const createCart = async (lines: Array<[sku: string, qty: number]>) => {
      const {
        data: { cart },
      } = await api.post(
        "/store/carts",
        { region_id: seed.region.id, email: DEMO_BUYERS[0].email, metadata: { channel: "business", tenant: "marketplace" } },
        { headers }
      )
      for (const [sku, quantity] of lines) {
        await api.post(`/store/carts/${cart.id}/line-items`, { variant_id: variantBySku[sku], quantity }, { headers })
      }
      await api.post(
        `/store/carts/${cart.id}`,
        { shipping_address: { first_name: "T", last_name: "Buyer", address_1: "1 Test St", city: "Austin", postal_code: "78701", country_code: "us" } },
        { headers }
      )
      return cart.id as string
    }

    const checkout = (cart_id: string) => api.post("/store/marketplace/checkout", { cart_id }, { headers })

    /** Vendor portal login (Medusa auth, actor type "vendor"). */
    const vendorHeaders = async (login: { email: string; password: string }) => {
      const { data } = await api.post("/auth/vendor/emailpass", login)
      return { authorization: `Bearer ${data.token}` }
    }
    const fail = (p: Promise<any>) => p.then(() => { throw new Error("expected the request to fail") }, (e) => e.response)

    it("one mixed-vendor cart → one parent order → one suborder per vendor via the right adapter", async () => {
      const cartId = await createCart([
        ["APX-GLV-100", 2], // $13.20 each
        ["APX-ETP-12", 1], //  $49.50
        ["BRT-STL-200", 1], // $110.00 (ref $100)
        ["CDR-BTL-750", 3], // $16.50 each, Cedar has 40 in stock
      ])

      const { data: allocation } = await api.get(`/store/marketplace/carts/${cartId}/allocation`, { headers })
      expect(allocation.groups.map((g: any) => g.vendor_code)).toEqual(["apex", "brightline", "cedar"])

      const { data: view } = await checkout(cartId)

      const expectedItems = 2 * 13.2 + 49.5 + 110 + 3 * 16.5
      expect(view.order.item_total).toBeCloseTo(expectedItems, 2)
      expect(view.suborders).toHaveLength(3)

      const byVendor = Object.fromEntries(view.suborders.map((s: any) => [s.vendor.code, s]))
      expect(byVendor.apex.items.map((i: any) => i.vendor_sku).sort()).toEqual(["APX-ETP-12", "APX-GLV-100"])
      // API integrations answer immediately...
      expect(byVendor.apex).toMatchObject({ status: "accepted", external_order_id: expect.stringMatching(/^VA-/) })
      expect(byVendor.brightline).toMatchObject({ status: "accepted", external_order_id: expect.stringMatching(/^VB-PO-/) })
      // ...the portal vendor decides later
      expect(byVendor.cedar).toMatchObject({ status: "pending", external_order_id: null })
      expect(view.marketplace.routing_status).toBe("awaiting_vendors")

      // $100 reference → $110 buyer / $90 vendor / $20 marketplace. The shopper's view shows only the $110;
      // the split is in the internal (admin) view.
      expect(byVendor.brightline).toMatchObject({ subtotal: 110 })
      const internal = await loadMarketplaceOrderView(container, view.order.id, { internal: true })
      expect(internal.suborders.find((s: any) => s.vendor.code === "brightline")).toMatchObject({ subtotal: 110, vendor_payout: 90, marketplace_fee: 20 })
      expect(internal.reconciliation!.reconciles).toBe(true)

      // exactly one parent order + one suborder per vendor persisted
      const marketplace = container.resolve<MarketplaceModuleService>(MARKETPLACE_MODULE)
      expect(await marketplace.listMarketplaceOrders({ order_id: view.order.id })).toHaveLength(1)
      expect(await marketplace.listVendorSuborders({ order_id: view.order.id })).toHaveLength(3)

      // Cedar sees the order in its portal inbox with stock, then accepts it
      const cedarHeaders = await vendorHeaders(DEMO_VENDOR_LOGINS.cedar)
      const { data: inbox } = await api.get("/vendors/me/suborders", { headers: cedarHeaders })
      expect(inbox.suborders).toHaveLength(1)
      expect(inbox.suborders[0]).toMatchObject({ status: "pending", can_accept: true })
      expect(inbox.suborders[0].items[0]).toMatchObject({ vendor_sku: "CDR-BTL-750", quantity: 3, in_stock: 40 })

      const { data: products } = await api.get("/vendors/me/products", { headers: cedarHeaders })
      expect(products.products.find((p: any) => p.vendor_sku === "CDR-BTL-750").reserved).toBe(3)

      const { data: decided } = await api.post(
        `/vendors/me/suborders/${byVendor.cedar.id}/decision`,
        { decision: "accept" },
        { headers: cedarHeaders }
      )
      expect(decided).toMatchObject({ status: "accepted", routing_status: "routed", external_order_id: expect.stringMatching(/^VP-/) })

      // accepting deducted the stock and consumed the checkout reservation
      const { data: after } = await api.get("/vendors/me/products", { headers: cedarHeaders })
      expect(after.products.find((p: any) => p.vendor_sku === "CDR-BTL-750")).toMatchObject({ in_stock: 37, reserved: 0 })

      // the buyer sees all three accepted
      const { data: buyerView } = await api.get(`/store/marketplace/orders/${view.order.id}`, { headers })
      expect(buyerView.suborders.every((s: any) => s.status === "accepted")).toBe(true)

      // buyer order history + ownership enforcement
      const { data: history } = await api.get("/store/marketplace/orders", { headers })
      expect(history.orders.map((o: any) => o.order_id)).toEqual([view.order.id])
      const { data: other } = await api.post("/auth/customer/emailpass", {
        email: DEMO_BUYERS[1].email,
        password: DEMO_BUYERS[1].password,
      })
      const forbidden = await fail(
        api.get(`/store/marketplace/orders/${view.order.id}`, {
          headers: { ...headers, authorization: `Bearer ${other.token}` },
        })
      )
      expect(forbidden.status).toBe(404)
    })

    it("partial failure: short stock blocks accept, vendor rejects; timeout is isolated; retry does not duplicate", async () => {
      const marketplace = container.resolve<MarketplaceModuleService>(MARKETPLACE_MODULE)
      const mockVendors = container.resolve<MockVendorModuleService>(MOCK_VENDOR_MODULE)
      const brightline = seed.vendors.find((v) => v.code === "brightline")!
      await marketplace.updateVendors({ id: brightline.id, adapter_config: { simulation_mode: "timeout" } })

      // Cedar has only 5 mats; the marketplace still takes the order (backorder allowed)
      const cartId = await createCart([["APX-GLV-100", 1], ["BRT-STL-200", 1], ["CDR-MAT-06", 6]])
      const { data: view } = await checkout(cartId)

      const byVendor = Object.fromEntries(view.suborders.map((s: any) => [s.vendor.code, s]))
      expect(byVendor.apex.status).toBe("accepted")
      expect(byVendor.cedar.status).toBe("pending")
      expect(byVendor.brightline.status).toBe("needs_review")
      expect(byVendor.brightline.external_order_id).toBeNull()
      expect(view.marketplace.routing_status).toBe("needs_review")

      // Cedar cannot accept 6 with 5 in stock; it rejects with a reason
      const cedarHeaders = await vendorHeaders(DEMO_VENDOR_LOGINS.cedar)
      const { data: inbox } = await api.get("/vendors/me/suborders", { headers: cedarHeaders })
      expect(inbox.suborders[0]).toMatchObject({
        can_accept: false,
        shortages: [{ vendor_sku: "CDR-MAT-06", ordered: 6, in_stock: 5 }],
      })
      const refused = await fail(
        api.post(`/vendors/me/suborders/${byVendor.cedar.id}/decision`, { decision: "accept" }, { headers: cedarHeaders })
      )
      expect(refused.status).toBe(400)
      expect(refused.data.message).toMatch(/Not enough stock/)

      const noReason = await fail(
        api.post(`/vendors/me/suborders/${byVendor.cedar.id}/decision`, { decision: "reject" }, { headers: cedarHeaders })
      )
      expect(noReason.status).toBe(400)

      const { data: rejected } = await api.post(
        `/vendors/me/suborders/${byVendor.cedar.id}/decision`,
        { decision: "reject", reason: "Only 5 mats in stock" },
        { headers: cedarHeaders }
      )
      expect(rejected.status).toBe("rejected")
      // rejection released the reservation and left the stock untouched
      const { data: products } = await api.get("/vendors/me/products", { headers: cedarHeaders })
      expect(products.products.find((p: any) => p.vendor_sku === "CDR-MAT-06")).toMatchObject({ in_stock: 5, reserved: 0 })

      // Vendor B did receive the order before the (simulated) timeout
      const before = await mockVendors.listMockVendorOrders({ vendor_id: brightline.id })
      expect(before).toHaveLength(1)

      const { result } = await retryVendorSuborderWorkflow(container).run({
        input: { suborder_id: byVendor.brightline.id },
      })
      expect(result.status).toBe("accepted")

      const after = await mockVendors.listMockVendorOrders({ vendor_id: brightline.id })
      expect(after).toHaveLength(1) // no duplicate order at the vendor
      const [suborder] = await marketplace.listVendorSuborders(
        { id: byVendor.brightline.id },
        { relations: ["submissions"] }
      )
      expect(suborder.external_order_id).toBe(after[0].external_order_id)
      expect(suborder.submissions.map((s) => `${s.action}:${s.outcome}`).sort()).toEqual([
        "lookup:accepted",
        "submit:needs_review",
      ])

      // rejected suborders are final: retry is refused
      await expect(
        retryVendorSuborderWorkflow(container).run({ input: { suborder_id: byVendor.cedar.id } })
        // the workflow engine rethrows a serialized error object, so match on its message
      ).rejects.toMatchObject({ message: expect.stringMatching(/only pending\/needs_review/) })

      const [mpOrder] = await marketplace.listMarketplaceOrders({ order_id: view.order.id })
      expect(mpOrder.routing_status).toBe("partially_failed")
    })

    it("re-running the split for an order never creates duplicate suborders or deliveries", async () => {
      const cartId = await createCart([["APX-GLV-100", 1], ["CDR-BTL-750", 1]])
      const { data: view } = await checkout(cartId)
      await routeOrderToVendorsWorkflow(container).run({ input: { order_id: view.order.id } })

      const marketplace = container.resolve<MarketplaceModuleService>(MARKETPLACE_MODULE)
      const mockVendors = container.resolve<MockVendorModuleService>(MOCK_VENDOR_MODULE)
      const suborders = await marketplace.listVendorSuborders({ order_id: view.order.id }, { relations: ["submissions"] })
      expect(suborders).toHaveLength(2)
      expect(suborders.every((s) => s.submissions.length === 1)).toBe(true)
      expect(await mockVendors.listMockVendorOrders({})).toHaveLength(1) // Apex only; Cedar uses the portal
    })

    it("vendors only see and decide their own suborders", async () => {
      const cartId = await createCart([["CDR-BTL-750", 1]])
      const { data: view } = await checkout(cartId)
      const cedarSuborder = view.suborders[0]

      // Northwind (pending application) has an empty inbox and cannot act on Cedar's order
      const northwind = await vendorHeaders(DEMO_VENDOR_LOGINS.northwind)
      const { data: inbox } = await api.get("/vendors/me/suborders", { headers: northwind })
      expect(inbox.suborders).toHaveLength(0)
      const res = await fail(
        api.post(`/vendors/me/suborders/${cedarSuborder.id}/decision`, { decision: "accept" }, { headers: northwind })
      )
      expect(res.status).toBe(404)

      // a buyer token is not a vendor token
      expect((await fail(api.get("/vendors/me/suborders", { headers }))).status).toBe(401)
    })

    it("vendor onboarding: register → upload catalog (hidden) → admin approves → products go live", async () => {
      const login = { email: "sales@dovetail-supply.example", password: "dovetail-pass-1" }
      const { data: registration } = await api.post("/auth/vendor/emailpass/register", login)
      const { data: created } = await api.post(
        "/vendors",
        { name: "Dovetail Supply", contact_name: "Jordan Fry", email: login.email },
        { headers: { authorization: `Bearer ${registration.token}` } }
      )
      expect(created.vendor).toMatchObject({ code: "dovetail-supply", status: "onboarding" })

      const vendor = await vendorHeaders(login)
      const { data: me } = await api.get("/vendors/me", { headers: vendor })
      expect(me.vendor).toMatchObject({ name: "Dovetail Supply", status: "onboarding", adapter_type: "vendor-portal" })

      const upload = {
        products: [
          { title: "Bamboo Treatment Room Shelf", vendor_sku: "DMO-SHF-90", price: 93.5, stock: 12 },
          { title: "Ceramic Diffuser Bowl", vendor_sku: "DMO-BWL-18", price: 15.95, stock: 40, consumer: true },
        ],
      }
      // D2: the vendor sets the selling price (no markup); new products wait for review.
      const { data: uploaded } = await api.post("/vendors/me/products", upload, { headers: vendor })
      expect(
        uploaded.products.map((p: any) => [p.vendor_sku, p.product_status, p.moderation_status, p.buyer_price, p.reference_price, p.in_stock])
      ).toEqual([
        ["DMO-SHF-90", "proposed", "pending", 93.5, 93.5, 12],
        ["DMO-BWL-18", "proposed", "pending", 15.95, 15.95, 40],
      ])
      expect(uploaded.products.every((p: any) => p.currency_code === "usd" && p.thumbnail)).toBe(true)
      // the same SKU again is refused
      expect((await fail(api.post("/vendors/me/products", { products: [upload.products[0]] }, { headers: vendor }))).status).toBe(400)

      const storeTitles = async () =>
        (await api.get("/store/products?limit=100", { headers: { "x-publishable-api-key": seed.apiKeys[0].token } })).data.products.map(
          (p: any) => p.title
        )
      expect(await storeTitles()).not.toContain("Bamboo Treatment Room Shelf")

      const { result } = await reviewVendorWorkflow(container).run({
        input: { vendor_id: me.vendor.id, decision: "approve", note: "Welcome aboard" },
      })
      expect(result).toMatchObject({ status: "active" })
      expect(result.product_ids).toHaveLength(2)

      expect(await storeTitles()).toEqual(expect.arrayContaining(["Bamboo Treatment Room Shelf", "Ceramic Diffuser Bowl"]))
      const { data: listed } = await api.get("/vendors/me/products", { headers: vendor })
      expect(listed.products.map((p: any) => p.moderation_status)).toEqual(["approved", "approved"])
      // approval gave the vendor its own stock location, which holds the uploaded stock
      const query = container.resolve(ContainerRegistrationKeys.QUERY)
      const { data: withLocation } = await query.graph({ entity: "vendor", fields: ["stock_location.id"], filters: { id: me.vendor.id } })
      expect((withLocation[0] as any).stock_location?.id).toEqual(expect.any(String))
      const { data: approved } = await api.get("/vendors/me", { headers: vendor })
      expect(approved.vendor).toMatchObject({ status: "active", review_note: "Welcome aboard" })

      // the seeded Northwind application can be rejected; its products stay hidden
      const { result: rejected } = await reviewVendorWorkflow(container).run({
        input: { vendor_id: seed.northwind.id, decision: "reject", note: "Incomplete documents" },
      })
      expect(rejected.status).toBe("rejected")
      expect(await storeTitles()).not.toContain("Cotton Exam Gown, Pack of 10")
    })

    it("rejects checkout of a cart the buyer doesn't own", async () => {
      const cartId = await createCart([["APX-GLV-100", 1]])
      const { data: other } = await api.post("/auth/customer/emailpass", {
        email: DEMO_BUYERS[1].email,
        password: DEMO_BUYERS[1].password,
      })
      const res = await api
        .post("/store/marketplace/checkout", { cart_id: cartId }, { headers: { ...headers, authorization: `Bearer ${other.token}` } })
        .catch((e) => e.response)
      expect(res.status).toBe(404)
    })

    it("multi-variant demo products: one offer per variant, with its own price and stock", async () => {
      const storeHeaders = { "x-publishable-api-key": seed.apiKeys[0].token } // Business channel
      const { data } = await api.get("/store/marketplace/offers", { headers: storeHeaders })
      for (const sku of ["APX-VGL-S", "APX-VGL-M", "APX-VGL-L", "BRT-STP-1", "BRT-STP-2"]) {
        const matches = data.offers.filter((o: any) => o.vendor_sku === sku)
        expect(matches).toHaveLength(1)
        expect(matches[0].variant_id).toBe(variantBySku[sku])
      }

      const {
        data: { products },
      } = await api.get(
        `/store/products?handle=vinyl-exam-gloves-box-of-100&region_id=${seed.region.id}&fields=*variants.calculated_price,%2Bvariants.inventory_quantity`,
        { headers: storeHeaders }
      )
      expect(products).toHaveLength(1)
      const bySize = Object.fromEntries(products[0].variants.map((v: any) => [v.title, v]))
      expect(["Small", "Medium", "Large"].map((s) => bySize[s].calculated_price.calculated_amount)).toEqual([9.9, 9.9, 11])
      expect(bySize.Medium.inventory_quantity).toBe(6)
    })

    it("seed-variant-products: nothing to add after the seed, and a rerun repairs a missing offer link", async () => {
      expect(await addVariantDemoProducts(container)).toEqual({
        created: [],
        offersRepaired: [],
        stockLevelsRepaired: [],
        missingVariants: [],
      })

      // Simulate an interrupted run: Medium has lost its vendor offer link, so it isn't sellable.
      const query = container.resolve(ContainerRegistrationKeys.QUERY)
      const link = container.resolve(ContainerRegistrationKeys.LINK)
      const {
        data: [medium],
      } = await query.graph({ entity: "product_variant", fields: ["id", "vendor_offer.id"], filters: { id: variantBySku["APX-VGL-M"] } })
      await link.dismiss({
        [Modules.PRODUCT]: { product_variant_id: medium.id },
        [MARKETPLACE_MODULE]: { vendor_offer_id: (medium as any).vendor_offer.id },
      })
      const offersFor = async (sku: string) =>
        (await api.get("/store/marketplace/offers", { headers })).data.offers.filter((o: any) => o.vendor_sku === sku)
      expect(await offersFor("APX-VGL-M")).toHaveLength(0)

      const repair = await addVariantDemoProducts(container)
      expect(repair).toMatchObject({ created: [], offersRepaired: ["MKT-APX-VGL-M"], missingVariants: [] })
      const restored = await offersFor("APX-VGL-M")
      expect(restored).toHaveLength(1)
      expect(restored[0].variant_id).toBe(medium.id)
    })

    it("order view names each item's variant", async () => {
      const cartId = await createCart([
        ["APX-VGL-M", 2], // $9.90 each
        ["APX-GLV-100", 1], // single "Standard" variant
      ])
      const { data: placed } = await checkout(cartId)
      const { data: view } = await api.get(`/store/marketplace/orders/${placed.order.id}`, { headers })
      const items = view.suborders.find((s: any) => s.vendor.code === "apex").items
      expect(items.find((i: any) => i.vendor_sku === "APX-VGL-M")).toMatchObject({
        variant_title: "Medium",
        quantity: 2,
        line_total: 19.8,
      })
      expect(items.find((i: any) => i.vendor_sku === "APX-GLV-100").variant_title).toBe("Standard")

      // The new field doesn't change ownership: another customer still gets 404.
      const { data: other } = await api.post("/auth/customer/emailpass", {
        email: DEMO_BUYERS[1].email,
        password: DEMO_BUYERS[1].password,
      })
      const res = await fail(
        api.get(`/store/marketplace/orders/${placed.order.id}`, { headers: { ...headers, authorization: `Bearer ${other.token}` } })
      )
      expect(res.status).toBe(404)
      expect(res.data.suborders).toBeUndefined()
    })

    it("returns 404 for an order id that doesn't exist", async () => {
      // The storefront maps this 404 to its "We couldn't find that order" page.
      const res = await api.get("/store/marketplace/orders/order_doesnotexist", { headers }).catch((e) => e.response)
      expect(res.status).toBe(404)
    })
  },
})
