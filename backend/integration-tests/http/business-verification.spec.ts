import { medusaIntegrationTestRunner } from "@medusajs/test-utils"
import { MedusaContainer } from "@medusajs/framework/types"
import { MARKETPLACE_MODULE } from "../../src/modules/marketplace"
import MarketplaceModuleService from "../../src/modules/marketplace/service"
import { DEMO_BUYERS, seedMarketplace } from "../../src/scripts/seed-marketplace"
import { isVerifiedBusiness } from "../../src/workflows/marketplace/verified-business"
import { createAdminHeaders, failed } from "./helpers"

jest.setTimeout(600 * 1000)

const APPLICATION = { legal_name: "Shree Ganesh Traders", gstin: "27AAPFU0939F1ZV", state: "MH" }
const ROUTE = "/store/marketplace/business-verification"

medusaIntegrationTestRunner({
  env: {},
  testSuite: ({ api, getContainer }) => {
    let container: MedusaContainer
    let seed: NonNullable<Awaited<ReturnType<typeof seedMarketplace>>>
    let consumerBuyer: { headers: Record<string, string>; customerId: string }

    beforeEach(async () => {
      container = getContainer()
      seed = (await seedMarketplace(container))!
      // Jamie has no company and isn't verified by the fixture.
      const { data } = await api.post("/auth/customer/emailpass", { email: DEMO_BUYERS[2].email, password: DEMO_BUYERS[2].password })
      const headers = { "x-publishable-api-key": seed.apiKeys[0].token, authorization: `Bearer ${data.token}` }
      const { data: me } = await api.get("/store/customers/me", { headers })
      consumerBuyer = { headers, customerId: me.customer.id }
    })

    const records = () => container.resolve<MarketplaceModuleService>(MARKETPLACE_MODULE).listBusinessVerifications({ customer_id: consumerBuyer.customerId })

    /** A Business-channel cart of the legacy fixture (USD region) for the given headers. */
    const businessCart = async (headers: Record<string, string>, email: string) => {
      const variantId = seed.products.flatMap((p) => p.variants).find((v) => v.sku === "MKT-APX-GLV-100")!.id
      const {
        data: { cart },
      } = await api.post("/store/carts", { region_id: seed.region.id, email }, { headers })
      await api.post(`/store/carts/${cart.id}/line-items`, { variant_id: variantId, quantity: 1 }, { headers })
      await api.post(
        `/store/carts/${cart.id}`,
        { shipping_address: { first_name: "J", last_name: "R", address_1: "1 Test St", city: "Austin", postal_code: "78701", country_code: "us" } },
        { headers }
      )
      return cart.id as string
    }

    it("applies with a valid GSTIN once, refuses invalid ones and anonymous callers", async () => {
      const anonymous = await failed(api.post(ROUTE, APPLICATION, { headers: { "x-publishable-api-key": seed.apiKeys[0].token } }))
      expect(anonymous.status).toBe(401)

      const badCheck = await failed(api.post(ROUTE, { ...APPLICATION, gstin: "27AAPFU0939F1ZA" }, { headers: consumerBuyer.headers }))
      expect([badCheck.status, badCheck.data.message]).toEqual([400, "GSTIN check digit doesn't match"])
      const mismatch = await failed(api.post(ROUTE, { ...APPLICATION, gstin: "29AAPFU0939F1ZR" }, { headers: consumerBuyer.headers }))
      expect([mismatch.status, mismatch.data.message]).toEqual([400, "GSTIN state code doesn't match the state"])
      const missing = await failed(api.post(ROUTE, { gstin: APPLICATION.gstin }, { headers: consumerBuyer.headers }))
      expect(missing.status).toBe(400)
      expect(await records()).toHaveLength(0)
      expect((await api.get(ROUTE, { headers: consumerBuyer.headers })).data).toEqual({ application: null, verified: false })

      const created = await api.post(ROUTE, { ...APPLICATION, gstin: " 27aapfu0939f1zv " }, { headers: consumerBuyer.headers })
      expect(created.status).toBe(201)
      expect(created.data.application).toEqual(
        expect.objectContaining({ legal_name: "Shree Ganesh Traders", gstin: "27AAPFU0939F1ZV", state_code: "27", status: "pending" })
      )
      const { data: read } = await api.get(ROUTE, { headers: consumerBuyer.headers })
      expect(read).toEqual({ application: created.data.application, verified: false })

      const again = await failed(api.post(ROUTE, APPLICATION, { headers: consumerBuyer.headers }))
      expect([again.status, again.data.code]).toEqual([409, "business_verification_exists"])
      expect(await records()).toHaveLength(1)
    })

    it("allows only one of two parallel applications", async () => {
      const results = await Promise.all([1, 2].map(() => api.post(ROUTE, APPLICATION, { headers: consumerBuyer.headers }).then((r) => r.status, (e) => e.response.status)))
      expect(results.sort()).toEqual([201, 409])
      expect(await records()).toHaveLength(1)
    })

    it("gates Business checkout on verification; an admin approval opens invoice, a second review conflicts", async () => {
      const cartId = await businessCart(consumerBuyer.headers, DEMO_BUYERS[2].email)
      const blocked = await failed(api.post("/store/marketplace/checkout", { cart_id: cartId }, { headers: consumerBuyer.headers }))
      expect([blocked.status, blocked.data.code]).toEqual([400, "business_verification_required"])
      const { data: orders } = await api.get("/store/marketplace/orders", { headers: consumerBuyer.headers })
      expect(orders.orders).toHaveLength(0)

      const { data: applied } = await api.post(ROUTE, APPLICATION, { headers: consumerBuyer.headers })
      const admin = await createAdminHeaders(container, api, "bv-admin")

      const { data: list } = await api.get("/admin/marketplace/business-verifications?status=pending", { headers: admin.headers })
      expect(list.business_verifications).toEqual([
        expect.objectContaining({ id: applied.application.id, status: "pending", customer: expect.objectContaining({ email: DEMO_BUYERS[2].email }) }),
      ])

      const noReason = await failed(api.post(`/admin/marketplace/business-verifications/${applied.application.id}/review`, { decision: "reject" }, { headers: admin.headers }))
      expect(noReason.status).toBe(400)

      const { data: approved } = await api.post(
        `/admin/marketplace/business-verifications/${applied.application.id}/review`,
        { decision: "approve" },
        { headers: admin.headers }
      )
      expect(approved.business_verification).toEqual(expect.objectContaining({ status: "approved", reviewed_at: expect.any(String) }))
      expect((await records())[0].reviewed_by).toBe(admin.userId)
      expect(await isVerifiedBusiness(container, consumerBuyer.customerId)).toBe(true)
      expect((await api.get(ROUTE, { headers: consumerBuyer.headers })).data.verified).toBe(true)

      const twice = await failed(api.post(`/admin/marketplace/business-verifications/${applied.application.id}/review`, { decision: "approve" }, { headers: admin.headers }))
      expect([twice.status, twice.data.code]).toEqual([409, "business_verification_reviewed"])

      const { data: view } = await api.post("/store/marketplace/checkout", { cart_id: cartId, payment: { method: "invoice" } }, { headers: consumerBuyer.headers })
      expect(view.order.payment.method).toBe("invoice")
    })

    it("answers 409, not 500, to the second of two concurrent reviews, and applies only one", async () => {
      const { data: applied } = await api.post(ROUTE, APPLICATION, { headers: consumerBuyer.headers })
      const admin = await createAdminHeaders(container, api, "bv-admin")
      const review = (body: Record<string, unknown>) =>
        api.post(`/admin/marketplace/business-verifications/${applied.application.id}/review`, body, { headers: admin.headers }).then(
          (r) => ({ status: r.status, decision: body.decision }),
          (e) => ({ status: e.response.status, decision: body.decision, code: e.response.data.code })
        )
      const results = await Promise.all([review({ decision: "approve" }), review({ decision: "reject", note: "Duplicate review" })])
      expect(results.map((r) => r.status).sort()).toEqual([200, 409])
      const loser = results.find((r) => r.status === 409)!
      expect((loser as any).code).toBe("business_verification_reviewed")

      // The stored outcome and the group membership match the review that won.
      const winner = results.find((r) => r.status === 200)!
      const [record] = await records()
      expect(record.status).toBe(winner.decision === "approve" ? "approved" : "rejected")
      expect(await isVerifiedBusiness(container, consumerBuyer.customerId)).toBe(winner.decision === "approve")
    })

    it("rejection keeps the customer out of the group and lets them apply again; shoppers can't review", async () => {
      const { data: applied } = await api.post(ROUTE, APPLICATION, { headers: consumerBuyer.headers })
      const asShopper = await failed(api.post(`/admin/marketplace/business-verifications/${applied.application.id}/review`, { decision: "approve" }, { headers: consumerBuyer.headers }))
      expect(asShopper.status).toBe(401)

      const admin = await createAdminHeaders(container, api, "bv-admin")
      const { data } = await api.post(
        `/admin/marketplace/business-verifications/${applied.application.id}/review`,
        { decision: "reject", note: "GSTIN belongs to another business" },
        { headers: admin.headers }
      )
      expect(data.business_verification).toEqual(expect.objectContaining({ status: "rejected", note: "GSTIN belongs to another business" }))
      expect(await isVerifiedBusiness(container, consumerBuyer.customerId)).toBe(false)

      const reapplied = await api.post(ROUTE, APPLICATION, { headers: consumerBuyer.headers })
      expect(reapplied.status).toBe(201)
      expect(await records()).toHaveLength(2)
    })
  },
})
