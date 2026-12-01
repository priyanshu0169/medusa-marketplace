import { PaymentSessionStatus } from "@medusajs/framework/utils"
import { paypalAvailable } from "../availability"
import PayPalSandboxProvider from "../service"

const CART_ID = "cart_01TEST"

const make = (options: Record<string, unknown> = {}) =>
  new PayPalSandboxProvider({ logger: console } as any, { clientId: "test-client", clientSecret: "test-secret", ...options })

/** Session data as the checkout route builds it: the browser's PayPal order id plus the server-side cart id. */
async function session(provider: PayPalSandboxProvider, data: Record<string, unknown> = {}, amount = 139.7) {
  const { data: sessionData } = await provider.initiatePayment({
    amount,
    currency_code: "usd",
    data: { paypal_order_id: "5O190127TN364715T", expected_cart_id: CART_ID, ...data },
  })
  return sessionData!
}

/** What PayPal's API returns for the order. Defaults: captured in full for this cart. */
const paypalOrder = (overrides: { status?: string; captureStatus?: string; value?: string; currency?: string; customId?: string } = {}) => ({
  status: overrides.status ?? "COMPLETED",
  payer: { email_address: "sb-buyer@personal.example.com" },
  purchase_units: [
    {
      custom_id: overrides.customId ?? CART_ID,
      payments: {
        captures: [
          {
            id: "CAP-1",
            status: overrides.captureStatus ?? "COMPLETED",
            amount: { value: overrides.value ?? "139.70", currency_code: overrides.currency ?? "USD" },
          },
        ],
      },
    },
  ],
})

/** Mocks PayPal's OAuth and order endpoints; returns the fetch spy. */
function mockPayPal(order: unknown) {
  return jest.spyOn(global, "fetch").mockImplementation(async (url: any) => {
    if (String(url).endsWith("/v1/oauth2/token")) return new Response(JSON.stringify({ access_token: "tok" }))
    return new Response(JSON.stringify(order))
  })
}

describe("PayPal availability", () => {
  it("needs both the client id and the client secret", () => {
    expect(paypalAvailable({})).toBe(false)
    expect(paypalAvailable({ PAYPAL_CLIENT_ID: "id" })).toBe(false)
    expect(paypalAvailable({ PAYPAL_CLIENT_ID: "id", PAYPAL_CLIENT_SECRET: " " })).toBe(false)
    expect(paypalAvailable({ PAYPAL_CLIENT_ID: "id", PAYPAL_CLIENT_SECRET: "secret" })).toBe(true)
  })
})

describe("PayPal sandbox provider", () => {
  afterEach(() => jest.restoreAllMocks())

  it("refuses to run against PayPal's live API", () => {
    expect(() => PayPalSandboxProvider.validateOptions({ apiBase: "https://api-m.paypal.com" })).toThrow(/sandbox-only/)
    expect(() => PayPalSandboxProvider.validateOptions({ apiBase: "https://api-m.sandbox.paypal.com" })).not.toThrow()
  })

  it("records the expected amount and the cart when the session is created", async () => {
    const data = await session(make())
    expect(data).toMatchObject({ expected_amount: "139.70", expected_currency: "USD", expected_cart_id: CART_ID })
  })

  it("without a client secret, accepts nothing, even a report that claims a completed capture (S1)", async () => {
    const fetchMock = jest.spyOn(global, "fetch")
    const provider = make({ clientSecret: undefined })
    const forged = { paypal_status: "COMPLETED", paypal_amount: "139.70", paypal_currency: "USD", paypal_capture_id: "X" }
    await expect(provider.authorizePayment({ data: await session(provider, forged) })).rejects.toThrow(/can't be verified/)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("accepts an order PayPal reports as captured in full for this cart, as captured and verified", async () => {
    const fetchMock = mockPayPal(paypalOrder())
    const provider = make()
    const result = await provider.authorizePayment({ data: await session(provider) })
    expect(result.status).toBe(PaymentSessionStatus.CAPTURED)
    expect(result.data).toMatchObject({ paypal_capture_id: "CAP-1", verified_with_paypal: true })
    expect(String(fetchMock.mock.calls[1][0])).toContain("/v2/checkout/orders/5O190127TN364715T")
  })

  it("ignores what the browser reports and uses PayPal's status", async () => {
    mockPayPal(paypalOrder({ status: "APPROVED", captureStatus: "PENDING" }))
    const provider = make()
    const forged = { paypal_status: "COMPLETED", paypal_amount: "139.70", paypal_currency: "USD" }
    await expect(provider.authorizePayment({ data: await session(provider, forged) })).rejects.toThrow(/not completed/)
  })

  it("rejects a capture that isn't completed even when the order is", async () => {
    mockPayPal(paypalOrder({ captureStatus: "PENDING" }))
    const provider = make()
    await expect(provider.authorizePayment({ data: await session(provider) })).rejects.toThrow(/not completed/)
  })

  it("rejects a wrong amount or currency", async () => {
    mockPayPal(paypalOrder({ value: "10.00" }))
    const provider = make()
    await expect(provider.authorizePayment({ data: await session(provider) })).rejects.toThrow(/PayPal paid 10.00 USD/)
    jest.restoreAllMocks()
    mockPayPal(paypalOrder({ currency: "EUR" }))
    await expect(provider.authorizePayment({ data: await session(provider) })).rejects.toThrow(/order total is 139.70 USD/)
  })

  it("rejects a capture made for another cart", async () => {
    mockPayPal(paypalOrder({ customId: "cart_SOMEONE_ELSE" }))
    const provider = make()
    await expect(provider.authorizePayment({ data: await session(provider) })).rejects.toThrow(/different cart/)
  })

  it("rejects a session without a PayPal order or without the cart binding", async () => {
    const fetchMock = jest.spyOn(global, "fetch")
    const provider = make()
    await expect(provider.authorizePayment({ data: await session(provider, { paypal_order_id: undefined }) })).rejects.toThrow(
      /No PayPal payment/
    )
    await expect(provider.authorizePayment({ data: await session(provider, { expected_cart_id: undefined }) })).rejects.toThrow(
      /isn't linked to a cart/
    )
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("reports a payment as captured only once PayPal verified it", async () => {
    const provider = make()
    expect((await provider.getPaymentStatus({ data: { paypal_order_id: "X" } } as any)).status).toBe(PaymentSessionStatus.PENDING)
    expect((await provider.getPaymentStatus({ data: { paypal_order_id: "X", verified_with_paypal: true } } as any)).status).toBe(
      PaymentSessionStatus.CAPTURED
    )
  })

  it("refunds the PayPal capture when Medusa cancels a paid payment", async () => {
    const provider = make()
    const fetchMock = jest.spyOn(global, "fetch").mockImplementation(async (url: any) => {
      if (String(url).endsWith("/v1/oauth2/token")) return new Response(JSON.stringify({ access_token: "tok" }))
      return new Response(JSON.stringify({ id: "REF-1", status: "COMPLETED" }))
    })
    const { data } = await provider.cancelPayment({ data: { ...(await session(provider)), paypal_capture_id: "CAP-1" } })
    expect(String(fetchMock.mock.calls[1][0])).toContain("/v2/payments/captures/CAP-1/refund")
    expect(data).toMatchObject({ cancelled: true, last_refund: { id: "REF-1", amount: "139.70", sent_to_paypal: true } })
  })
})
