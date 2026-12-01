import CodPaymentProvider from "../service"

describe("CodPaymentProvider", () => {
  const provider = new CodPaymentProvider({} as any, {})

  it("authorises without client data and moves no money", async () => {
    const init = await provider.initiatePayment({ amount: 1180, currency_code: "inr", data: { evil: 1 } } as any)
    expect(init.id).toMatch(/^cod_/)
    expect(init.data).toEqual({ method: "cod" })
    const auth = await provider.authorizePayment({ data: { amount: 1 } } as any)
    expect(auth.status).toBe("authorized")
    expect(auth.data).toEqual({ method: "cod", authorized_at: expect.any(String) })
  })

  it("records capture, cancel and refund", async () => {
    expect((await provider.capturePayment({ data: { method: "cod" } } as any)).data).toMatchObject({ method: "cod", collected_at: expect.any(String) })
    expect((await provider.cancelPayment({ data: {} } as any)).data).toMatchObject({ cancelled_at: expect.any(String) })
    expect((await provider.refundPayment({ data: {}, amount: 10 } as any)).data).toMatchObject({ refund_recorded_at: expect.any(String) })
    expect(CodPaymentProvider.identifier).toBe("cod")
  })
})
