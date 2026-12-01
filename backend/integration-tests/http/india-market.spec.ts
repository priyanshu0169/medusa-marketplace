import { medusaIntegrationTestRunner } from "@medusajs/test-utils"
import { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { createProductsWorkflow } from "@medusajs/medusa/core-flows"
import { MARKETPLACE_MODULE } from "../../src/modules/marketplace"
import MarketplaceModuleService from "../../src/modules/marketplace/service"
import { DEMO_BUYERS, seedMarketplace } from "../../src/scripts/seed-marketplace"
import { ensureIndiaMarket, IndiaMarket } from "../../src/scripts/nexamart/market"

jest.setTimeout(600 * 1000)

const INDIAN_ADDRESS = {
  first_name: "Asha",
  last_name: "Rao",
  address_1: "12 MG Road",
  city: "Bengaluru",
  province: "KA",
  postal_code: "560001",
  country_code: "in",
}

medusaIntegrationTestRunner({
  env: {},
  testSuite: ({ api, getContainer }) => {
    let container: MedusaContainer
    let seed: NonNullable<Awaited<ReturnType<typeof seedMarketplace>>>
    let market: IndiaMarket
    let variantIds: Record<string, string>

    /** One INR product per GST slab under test, owned by Apex through a vendor offer (so checkout can route it). */
    async function createInrProducts() {
      const marketplace = container.resolve<MarketplaceModuleService>(MARKETPLACE_MODULE)
      const link = container.resolve(ContainerRegistrationKeys.LINK)
      const apex = seed.vendors.find((v) => v.code === "apex")!
      const specs = [
        { sku: "NX-KURTA", title: "Cotton Kurta", bps: 500, price: 1050 },
        { sku: "NX-EARBUDS", title: "Wireless Earbuds", bps: 1800, price: 1180 },
      ]
      const { result } = await createProductsWorkflow(container).run({
        input: {
          products: specs.map((s) => ({
            title: s.title,
            status: "published" as const,
            type_id: market.gstTypeIds[s.bps],
            shipping_profile_id: market.shippingProfileId,
            sales_channels: [{ id: seed.businessChannel.id }, { id: seed.consumerChannel.id }],
            options: [{ title: "Default", values: ["Default"] }],
            variants: [
              { title: "Default", sku: s.sku, manage_inventory: false, options: { Default: "Default" }, prices: [{ currency_code: "inr", amount: s.price }] },
            ],
          })),
        },
      })
      const ids: Record<string, string> = {}
      for (const [i, product] of result.entries()) {
        const variant = product.variants[0]
        const [offer] = await marketplace.createVendorOffers([{ vendor_sku: specs[i].sku, reference_price: specs[i].price, vendor_id: apex.id }])
        await link.create({ [Modules.PRODUCT]: { product_variant_id: variant.id }, [MARKETPLACE_MODULE]: { vendor_offer_id: offer.id } })
        ids[specs[i].sku] = variant.id
      }
      return ids
    }

    beforeEach(async () => {
      container = getContainer()
      seed = (await seedMarketplace(container))!
      market = await ensureIndiaMarket(container, { salesChannelIds: [seed.businessChannel.id, seed.consumerChannel.id] })
      variantIds = await createInrProducts()
    })

    const consumerHeaders = async () => {
      const buyer = DEMO_BUYERS[2] // no company: a consumer
      const { data } = await api.post("/auth/customer/emailpass", { email: buyer.email, password: buyer.password })
      return { "x-publishable-api-key": seed.apiKeys[1].token, authorization: `Bearer ${data.token}` }
    }

    const inrCart = async (headers: Record<string, string>, lines: Array<[string, number]>) => {
      const {
        data: { cart },
      } = await api.post("/store/carts", { region_id: market.region.id, email: DEMO_BUYERS[2].email }, { headers })
      for (const [sku, quantity] of lines) {
        await api.post(`/store/carts/${cart.id}/line-items`, { variant_id: variantIds[sku], quantity }, { headers })
      }
      await api.post(`/store/carts/${cart.id}`, { shipping_address: INDIAN_ADDRESS }, { headers })
      return cart.id as string
    }

    it("sets up India idempotently and bootstraps the storefront in INR", async () => {
      const again = await ensureIndiaMarket(container, { salesChannelIds: [seed.businessChannel.id, seed.consumerChannel.id] })
      expect(Object.values(again.report).every((s) => s === "existing")).toBe(true)
      expect(again.region.id).toBe(market.region.id)

      const query = container.resolve(ContainerRegistrationKeys.QUERY)
      const { data: regions } = await query.graph({ entity: "region", fields: ["id", "countries.iso_2"] })
      expect(regions.filter((r: any) => r.countries.some((c: any) => c.iso_2 === "in"))).toHaveLength(1)
      const { data: prefs } = await query.graph({
        entity: "price_preference",
        fields: ["attribute", "value", "is_tax_inclusive"],
        filters: { attribute: "currency_code", value: "inr" },
      })
      expect(prefs).toEqual([expect.objectContaining({ is_tax_inclusive: true })])

      const { data: config } = await api.get("/marketplace/storefront-config")
      expect(config.region).toEqual(expect.objectContaining({ id: market.region.id, currency_code: "inr" }))
      expect(config.payments).toEqual({ paypal: false, cod: true })
      expect(config.region.payment_providers).toBeUndefined()

      const { data: list } = await api.get(`/store/products?region_id=${market.region.id}&fields=*variants.calculated_price`, {
        headers: { "x-publishable-api-key": seed.apiKeys[1].token },
      })
      const earbuds = list.products.find((p: any) => p.title === "Wireless Earbuds")
      expect(earbuds.variants[0].calculated_price).toEqual(expect.objectContaining({ calculated_amount: 1180, currency_code: "inr" }))
    })

    it("prices INR carts tax-inclusive with simulated GST by product type, and lists free Standard delivery", async () => {
      const headers = await consumerHeaders()
      const cartId = await inrCart(headers, [["NX-EARBUDS", 1]])
      let { data } = await api.get(`/store/carts/${cartId}?fields=*items.tax_lines,+total,+tax_total`, { headers })
      expect(data.cart.currency_code).toBe("inr")
      expect(Number(data.cart.total)).toBe(1180)
      expect(Number(data.cart.tax_total)).toBe(180)
      expect(data.cart.items[0].tax_lines).toEqual([expect.objectContaining({ rate: 18, description: "GST 18% (simulated)" })])

      await api.post(`/store/carts/${cartId}/line-items`, { variant_id: variantIds["NX-KURTA"], quantity: 1 }, { headers })
      ;({ data } = await api.get(`/store/carts/${cartId}?fields=*items.tax_lines,+total,+tax_total`, { headers }))
      expect(Number(data.cart.total)).toBe(2230)
      expect(Number(data.cart.tax_total)).toBe(230)
      const kurta = data.cart.items.find((i: any) => i.variant_id === variantIds["NX-KURTA"])
      expect(kurta.tax_lines).toEqual([expect.objectContaining({ rate: 5, description: "GST 5% (simulated)" })])

      const { data: options } = await api.get(`/store/shipping-options?cart_id=${cartId}`, { headers })
      expect(options.shipping_options.map((o: any) => [o.name, Number(o.amount)])).toEqual([["Standard delivery", 0]])
    })

    it("checks out a Consumer INR cart by cash on delivery: authorised, not captured; client status ignored", async () => {
      const headers = await consumerHeaders()
      const fail = (p: Promise<any>) => p.then(() => { throw new Error("expected the request to fail") }, (e) => e.response)

      const invoiceCart = await inrCart(headers, [["NX-EARBUDS", 1]])
      const refused = await fail(api.post("/store/marketplace/checkout", { cart_id: invoiceCart, payment: { method: "invoice" } }, { headers }))
      expect(refused.status).toBe(400)
      expect(refused.data.code).toBe("payment_method_not_allowed")

      const { data: view } = await api.post(
        "/store/marketplace/checkout",
        { cart_id: invoiceCart, payment: { method: "cod", status: "captured", amount: 1 } },
        { headers }
      )
      expect(view.order.payment).toEqual(expect.objectContaining({ method: "cod", provider_id: "pp_cod_cod", captured_at: null }))
      expect(view.order.payment.status).toBe("authorized")
      expect(view.order.total).toBe(1180)
      expect(view.order.currency_code).toBe("inr")
      expect(JSON.stringify(view)).not.toMatch(/commission|payout|marketplace_fee|reference_price/)

      const query = container.resolve(ContainerRegistrationKeys.QUERY)
      const { data: payments } = await query.graph({ entity: "payment", fields: ["provider_id", "captured_at", "amount", "data"] })
      const cod = payments.filter((p: any) => p.provider_id === "pp_cod_cod")
      expect(cod).toHaveLength(1)
      expect(cod[0].captured_at).toBeNull()
      expect(Number(cod[0].amount)).toBe(1180)
      expect(cod[0].data).toEqual(expect.objectContaining({ method: "cod" }))
      expect((cod[0].data as any)?.status).toBeUndefined()
    })
  },
})
