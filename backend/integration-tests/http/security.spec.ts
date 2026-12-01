import { medusaIntegrationTestRunner } from "@medusajs/test-utils"
import { MedusaContainer } from "@medusajs/framework/types"
import { Modules } from "@medusajs/framework/utils"
import { MARKETPLACE_MODULE } from "../../src/modules/marketplace"
import MarketplaceModuleService from "../../src/modules/marketplace/service"
import { DEMO_BUYERS, DEMO_VENDOR_LOGINS, seedMarketplace } from "../../src/scripts/seed-marketplace"
import { backfillVendorOwnership } from "../../src/scripts/nexamart/backfill-ownership"

/** Keys that carry marketplace economics; none may appear anywhere in a shopper-facing response. */
const ECONOMICS_KEYS = [
  "reference_price",
  "commission_rate",
  "vendor_payout",
  "marketplace_fee",
  "vendor_payout_total",
  "marketplace_fee_total",
  "vendor_payouts",
  "marketplace_fees",
  "reconciliation",
  "totals",
]

/** Paths (like `$.suborders[0].items[1].vendor_payout`) of every economics key, at any depth. */
function leakedKeys(value: unknown, path = "$"): string[] {
  if (Array.isArray(value)) return value.flatMap((v, i) => leakedKeys(v, `${path}[${i}]`))
  if (value && typeof value === "object") {
    return Object.entries(value).flatMap(([k, v]) => [
      ...(ECONOMICS_KEYS.includes(k) ? [`${path}.${k}`] : []),
      ...leakedKeys(v, `${path}.${k}`),
    ])
  }
  return []
}

// Booting the test app runs every migration on a fresh database; on slow disks that alone exceeds 3 minutes.
jest.setTimeout(600 * 1000)

/**
 * Security regressions for the Phase 0 audit findings (docs/PROJECT_AUDIT.md §6). Each test fails on the
 * code before the fix it guards.
 */
medusaIntegrationTestRunner({
  env: {},
  testSuite: ({ api, getContainer }) => {
    let container: MedusaContainer
    let seed: NonNullable<Awaited<ReturnType<typeof seedMarketplace>>>
    let business: Record<string, string>
    let variantBySku: Record<string, string>

    beforeEach(async () => {
      container = getContainer()
      seed = (await seedMarketplace(container))!
      const { data } = await api.post("/auth/customer/emailpass", { email: DEMO_BUYERS[0].email, password: DEMO_BUYERS[0].password })
      business = { "x-publishable-api-key": seed.apiKeys[0].token, authorization: `Bearer ${data.token}` }
      variantBySku = Object.fromEntries(
        seed.products.flatMap((p) => p.variants.map((v) => [v.sku!.replace("MKT-", ""), v.id]))
      )
    })

    const createCart = async (headers: Record<string, string>, channel: string, lines: Array<[string, number]>) => {
      const {
        data: { cart },
      } = await api.post("/store/carts", { region_id: seed.region.id, metadata: { channel } }, { headers })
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
    const fail = (p: Promise<any>) => p.then(() => { throw new Error("expected the request to fail") }, (e) => e.response)

    describe("S1: PayPal is only accepted when the backend can verify it with PayPal", () => {
      const saved = { id: process.env.PAYPAL_CLIENT_ID, secret: process.env.PAYPAL_CLIENT_SECRET }
      beforeAll(() => {
        // A client id without a secret: the configuration that used to accept the browser's report.
        process.env.PAYPAL_CLIENT_ID = "sandbox-client-id"
        delete process.env.PAYPAL_CLIENT_SECRET
      })
      afterAll(() => {
        if (saved.id === undefined) delete process.env.PAYPAL_CLIENT_ID
        else process.env.PAYPAL_CLIENT_ID = saved.id
        if (saved.secret !== undefined) process.env.PAYPAL_CLIENT_SECRET = saved.secret
      })

      it("refuses a forged 'completed' PayPal checkout and creates no order", async () => {
        const cartId = await createCart(business, "business", [["APX-GLV-100", 1]])
        const forged = {
          method: "paypal",
          paypal_order_id: "FORGED-ORDER-1",
          paypal_status: "COMPLETED",
          paypal_amount: "13.20",
          paypal_currency: "USD",
          paypal_capture_id: "FORGED-CAPTURE",
        }
        const res = await fail(api.post("/store/marketplace/checkout", { cart_id: cartId, payment: forged }, { headers: business }))
        expect(res.status).toBe(400)
        expect(res.data.code).toBe("payment_method_not_allowed")

        const { data } = await api.get(`/store/carts/${cartId}`, { headers: business })
        expect(data.cart.completed_at).toBeFalsy()
        const marketplace = container.resolve<MarketplaceModuleService>(MARKETPLACE_MODULE)
        expect(await marketplace.listMarketplaceOrders({})).toHaveLength(0)
      })

      it("tells the storefront that PayPal is unavailable", async () => {
        const { data } = await api.get("/marketplace/storefront-config")
        expect(data.payments).toEqual({ paypal: false, cod: false })
      })

      it("reports PayPal as available once the backend has both the client id and the secret", async () => {
        process.env.PAYPAL_CLIENT_SECRET = "sandbox-secret-for-test"
        try {
          const { data } = await api.get("/marketplace/storefront-config")
          expect(data.payments).toEqual({ paypal: true, cod: false })
        } finally {
          delete process.env.PAYPAL_CLIENT_SECRET
        }
      })
    })

    describe("S2: payment methods are enforced per channel on the server", () => {
      const consumerHeaders = () => ({ ...business, "x-publishable-api-key": seed.apiKeys[1].token })

      it("refuses invoice for a Consumer-channel cart, explicit or omitted, and creates no order", async () => {
        const headers = consumerHeaders()
        const cartId = await createCart(headers, "consumer", [["APX-GLV-100", 1]])
        for (const body of [{ cart_id: cartId, payment: { method: "invoice" } }, { cart_id: cartId }]) {
          const res = await fail(api.post("/store/marketplace/checkout", body, { headers }))
          expect(res.status).toBe(400)
          expect(res.data.code).toBe("payment_method_not_allowed")
        }
        const { data } = await api.get(`/store/carts/${cartId}`, { headers })
        expect(data.cart.completed_at).toBeFalsy()
        const marketplace = container.resolve<MarketplaceModuleService>(MARKETPLACE_MODULE)
        expect(await marketplace.listMarketplaceOrders({})).toHaveLength(0)
      })

      it("still accepts invoice for a Business-channel cart", async () => {
        const cartId = await createCart(business, "business", [["APX-GLV-100", 1]])
        const { data } = await api.post("/store/marketplace/checkout", { cart_id: cartId, payment: { method: "invoice" } }, { headers: business })
        expect(data.order.id).toBeDefined()
        expect(data.suborders).toHaveLength(1)
      })
    })

    describe("S3: shopper-facing responses carry no marketplace economics", () => {
      /** Bearer headers for a fresh admin user (Medusa user module + emailpass identity). */
      const adminHeaders = async () => {
        const email = `security-admin-${Date.now()}@marketplace.example`
        const password = "security-admin-pass-1"
        const user = await container.resolve(Modules.USER).createUsers({ email })
        const auth = container.resolve(Modules.AUTH)
        const { authIdentity } = await auth.register("emailpass", { body: { email, password } } as any)
        await auth.updateAuthIdentities({ id: authIdentity!.id, app_metadata: { user_id: user.id } })
        const { data } = await api.post("/auth/user/emailpass", { email, password })
        return { authorization: `Bearer ${data.token}` }
      }

      it("checkout response, order view, order history and allocation: no economics at any depth", async () => {
        // Apex (API) + Brightline ($100 reference → $110) + Cedar (portal)
        const cartId = await createCart(business, "business", [["APX-GLV-100", 1], ["BRT-STL-200", 1], ["CDR-BTL-750", 1]])

        const { data: allocation } = await api.get(`/store/marketplace/carts/${cartId}/allocation`, { headers: business })
        expect(allocation.groups.map((g: any) => g.vendor_code)).toEqual(["apex", "brightline", "cedar"])
        expect(allocation.groups[1].lines[0]).toMatchObject({ vendor_sku: "BRT-STL-200", quantity: 1, unit_price: 110, line_total: 110 })
        expect(leakedKeys(allocation)).toEqual([])

        const { data: placed } = await api.post("/store/marketplace/checkout", { cart_id: cartId }, { headers: business })
        expect(leakedKeys(placed)).toEqual([])

        const { data: view } = await api.get(`/store/marketplace/orders/${placed.order.id}`, { headers: business })
        const brightline = view.suborders.find((s: any) => s.vendor.code === "brightline")
        expect(brightline).toMatchObject({ subtotal: 110 })
        expect(brightline.items[0]).toMatchObject({ unit_price: 110, line_total: 110 })
        expect(leakedKeys(view)).toEqual([])

        const { data: history } = await api.get("/store/marketplace/orders", { headers: business })
        expect(history.orders).toHaveLength(1)
        expect(leakedKeys(history)).toEqual([])
      })

      it("public catalog endpoints, including native field expansion onto the vendor offer, carry no economics", async () => {
        const store = { "x-publishable-api-key": seed.apiKeys[0].token }
        const { data: offers } = await api.get("/store/marketplace/offers", { headers: store })
        expect(offers.offers.length).toBeGreaterThan(0)
        expect(leakedKeys(offers)).toEqual([])

        const { data: config } = await api.get("/marketplace/storefront-config")
        expect(leakedKeys(config)).toEqual([])

        // Asking the native Store API for the linked offer must not reveal the vendor's reference price:
        // Medusa either refuses the field (4xx) or leaves it out.
        for (const fields of ["*variants.vendor_offer", "+variants.vendor_offer.reference_price", "*variants.vendor_offer.vendor"]) {
          const res = await api
            .get(`/store/products?limit=100&fields=${encodeURIComponent(fields)}`, { headers: store })
            .catch((e) => e.response)
          if (res.status < 400) expect(leakedKeys(res.data)).toEqual([])
          else expect(res.status).toBeLessThan(500)
        }

        // Phase 1 links products to their vendor and brand. Expanding those links from the Store API must not reveal
        // the vendor record (commission rate, adapter configuration, internal metadata).
        await backfillVendorOwnership(container)
        for (const fields of ["*vendor", "+vendor.commission_rate", "+vendor.metadata", "+vendor.adapter_config", "*vendor.stock_location", "*brand"]) {
          const res = await api
            .get(`/store/products?limit=100&fields=${encodeURIComponent(fields)}`, { headers: store })
            .catch((e) => e.response)
          if (res.status < 400) {
            expect([fields, leakedKeys(res.data)]).toEqual([fields, []])
            expect([fields, JSON.stringify(res.data).includes("adapter_config")]).toEqual([fields, false])
          } else expect([fields, res.status < 500]).toEqual([fields, true])
        }
      })

      it("the native order API, including expansion onto the vendor offer, carries no economics", async () => {
        const cartId = await createCart(business, "business", [["BRT-STL-200", 1]])
        const { data: placed } = await api.post("/store/marketplace/checkout", { cart_id: cartId }, { headers: business })
        for (const fields of ["", "*items", "*items.variant.vendor_offer", "+metadata"]) {
          const qs = fields ? `?fields=${encodeURIComponent(fields)}` : ""
          const res = await api.get(`/store/orders/${placed.order.id}${qs}`, { headers: business }).catch((e) => e.response)
          if (res.status < 400) expect(leakedKeys(res.data)).toEqual([])
          else expect(res.status).toBeLessThan(500)
        }
      })

      it("admins still see the economics, and they reconcile", async () => {
        const cartId = await createCart(business, "business", [["BRT-STL-200", 1]])
        const { data: placed } = await api.post("/store/marketplace/checkout", { cart_id: cartId }, { headers: business })
        const { data: internal } = await api.get(`/admin/marketplace/orders/${placed.order.id}`, { headers: await adminHeaders() })
        // $100 reference → $110 buyer / $90 vendor / $20 marketplace
        expect(internal.suborders[0]).toMatchObject({ subtotal: 110, vendor_payout: 90, marketplace_fee: 20 })
        expect(internal.suborders[0].items[0]).toMatchObject({ reference_price: 100, commission_rate: 0.1 })
        expect(internal.marketplace).toMatchObject({ vendor_payout_total: 90, marketplace_fee_total: 20 })
        expect(internal.reconciliation.reconciles).toBe(true)
      })

      it("allocation of another shopper's cart is still 404 and reveals nothing", async () => {
        const cartId = await createCart(business, "business", [["APX-GLV-100", 1]])
        const { data: other } = await api.post("/auth/customer/emailpass", { email: DEMO_BUYERS[1].email, password: DEMO_BUYERS[1].password })
        const res = await fail(
          api.get(`/store/marketplace/carts/${cartId}/allocation`, { headers: { ...business, authorization: `Bearer ${other.token}` } })
        )
        expect(res.status).toBe(404)
        expect(res.data.message).toBe(`Cart ${cartId} not found`)
        expect(res.data.groups).toBeUndefined()
      })

      it("vendors still see their own payout in their inbox, and shoppers can't call the admin view", async () => {
        const cartId = await createCart(business, "business", [["CDR-BTL-750", 2]])
        const { data: placed } = await api.post("/store/marketplace/checkout", { cart_id: cartId }, { headers: business })
        const { data: login } = await api.post("/auth/vendor/emailpass", DEMO_VENDOR_LOGINS.cedar)
        const { data: inbox } = await api.get("/vendors/me/suborders", { headers: { authorization: `Bearer ${login.token}` } })
        const mine = inbox.suborders.find((s: any) => s.id === placed.suborders[0].id)
        // 2 × $15.00 reference at 10% commission → $27.00 for Cedar (the buyer paid 2 × $16.50)
        expect(mine.vendor_payout).toBe(27)
        expect(mine.items[0].vendor_payout).toBe(27)

        const res = await fail(api.get(`/admin/marketplace/orders/${placed.order.id}`, { headers: business }))
        expect(res.status).toBe(401)
      })
    })

    describe("authentication on every protected custom route", () => {
      const PROTECTED: Array<[method: "get" | "post", path: string]> = [
        ["get", "/store/marketplace/orders"],
        ["get", "/store/marketplace/orders/order_x"],
        ["get", "/store/marketplace/carts/cart_x/allocation"],
        ["post", "/store/marketplace/checkout"],
        ["get", "/vendors/me"],
        ["get", "/vendors/me/products"],
        ["post", "/vendors/me/products"],
        ["post", "/vendors/me/products/voff_x"],
        ["get", "/vendors/me/suborders"],
        ["post", "/vendors/me/suborders/vso_x/decision"],
        ["post", "/vendors"],
        ["get", "/admin/marketplace/vendors"],
        ["post", "/admin/marketplace/vendors/ven_x"],
        ["post", "/admin/marketplace/vendors/ven_x/review"],
        ["get", "/admin/marketplace/orders"],
        ["get", "/admin/marketplace/orders/order_x"],
        ["post", "/admin/marketplace/suborders/vso_x/retry"],
        ["get", "/admin/marketplace/mock-vendor-orders"],
        ["get", "/admin/marketplace/tenants"],
      ]
      const call = (method: "get" | "post", path: string, headers: Record<string, string>) =>
        (method === "get" ? api.get(path, { headers }) : api.post(path, {}, { headers })).then((r) => r, (e) => e.response)

      it("answers 401 without a token", async () => {
        const store = { "x-publishable-api-key": seed.apiKeys[0].token }
        for (const [method, path] of PROTECTED) {
          const res = await call(method, path, store)
          expect([method, path, res.status]).toEqual([method, path, 401])
        }
      })

      it("answers 401 to a token of the wrong actor type", async () => {
        const { data: vendor } = await api.post("/auth/vendor/emailpass", DEMO_VENDOR_LOGINS.cedar)
        const vendorToken = { authorization: `Bearer ${vendor.token}`, "x-publishable-api-key": seed.apiKeys[0].token }
        for (const [method, path] of PROTECTED) {
          // Vendor routes get a shopper token; store and admin routes get a vendor token.
          const res = await call(method, path, path.startsWith("/vendors") ? business : vendorToken)
          expect([method, path, res.status]).toEqual([method, path, 401])
        }
      })
    })

    describe("S4: rate limiting and sign-in lockout", () => {
      // Limits are read per request, so each test lowers the one it exercises. Unique emails keep the
      // per-identifier windows of different tests apart.
      const saved = { ...process.env }
      beforeEach(() => {
        process.env.RATE_LIMIT_ENABLED = "true"
      })
      afterEach(() => {
        for (const key of Object.keys(process.env)) if (key.startsWith("RATE_LIMIT_")) delete process.env[key]
        Object.assign(process.env, Object.fromEntries(Object.entries(saved).filter(([k]) => k.startsWith("RATE_LIMIT_"))))
      })
      const unique = (name: string) => `${name}-${Date.now()}-${Math.round(Math.random() * 1e6)}@security.example`

      it("limits sign-in per email with 429, Retry-After and rate_limited; other emails still sign in", async () => {
        process.env.RATE_LIMIT_SIGNIN_PER_IDENTIFIER = "3"
        const email = unique("guess")
        for (let i = 0; i < 3; i++) {
          expect((await fail(api.post("/auth/customer/emailpass", { email, password: "wrong-password" }))).status).toBe(401)
        }
        const limited = await fail(api.post("/auth/customer/emailpass", { email, password: "wrong-password" }))
        expect(limited.status).toBe(429)
        expect(limited.data.code).toBe("rate_limited")
        const retryAfter = Number(limited.headers["retry-after"])
        expect(retryAfter).toBeGreaterThanOrEqual(1)
        expect(retryAfter).toBeLessThanOrEqual(60)

        const ok = await api.post("/auth/customer/emailpass", { email: DEMO_BUYERS[1].email, password: DEMO_BUYERS[1].password })
        expect(ok.status).toBe(200)
      })

      it("locks an email after repeated wrong passwords, even when the right one follows", async () => {
        process.env.RATE_LIMIT_LOCKOUT_FAILURES = "3"
        const login = { email: unique("owner"), password: "correct-horse-battery-1" }
        await api.post("/auth/vendor/emailpass/register", login)
        expect((await api.post("/auth/vendor/emailpass", login)).status).toBe(200)

        for (let i = 0; i < 3; i++) {
          expect((await fail(api.post("/auth/vendor/emailpass", { ...login, password: "wrong" }))).status).toBe(401)
        }
        const locked = await fail(api.post("/auth/vendor/emailpass", login))
        expect(locked.status).toBe(429)
        expect(locked.data.code).toBe("rate_limited")
        // The lockout is per actor type: the same email isn't locked on the customer sign-in route.
        const asCustomer = await api.post("/auth/customer/emailpass", login).catch((e) => e.response)
        expect(asCustomer.status).not.toBe(429)
      })

      it("limits registration per IP", async () => {
        process.env.RATE_LIMIT_REGISTER_PER_IP = "2"
        for (let i = 0; i < 2; i++) {
          expect((await api.post("/auth/customer/emailpass/register", { email: unique("signup"), password: "signup-pass-1" })).status).toBe(200)
        }
        const limited = await fail(api.post("/auth/customer/emailpass/register", { email: unique("signup"), password: "signup-pass-1" }))
        expect(limited.status).toBe(429)
        expect(limited.data.code).toBe("rate_limited")
      })

      it("limits checkout per customer before the route runs", async () => {
        process.env.RATE_LIMIT_CHECKOUT_PER_CUSTOMER = "1"
        const first = await fail(api.post("/store/marketplace/checkout", { cart_id: "cart_doesnotexist" }, { headers: business }))
        expect(first.status).toBe(404)
        const second = await fail(api.post("/store/marketplace/checkout", { cart_id: "cart_doesnotexist" }, { headers: business }))
        expect(second.status).toBe(429)
        expect(second.data.code).toBe("rate_limited")
      })
    })
  },
})
