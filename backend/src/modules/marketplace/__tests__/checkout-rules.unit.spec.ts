import { allowedPaymentMethods } from "../checkout-rules"

const none = { paypalAvailable: false, codAvailable: false, verifiedBusiness: false }

describe("allowedPaymentMethods", () => {
  it("allows invoice only in the Business channel for a verified business", () => {
    expect(allowedPaymentMethods({ ...none, channel: "business", verifiedBusiness: true })).toEqual(["invoice"])
    expect(allowedPaymentMethods({ ...none, channel: "business" })).toEqual([])
    expect(allowedPaymentMethods({ ...none, channel: "consumer", verifiedBusiness: true })).toEqual([])
  })

  it("allows PayPal in any marketplace channel only when the backend can verify it", () => {
    expect(allowedPaymentMethods({ ...none, channel: "consumer", paypalAvailable: true })).toEqual(["paypal"])
    expect(allowedPaymentMethods({ ...none, channel: "business", paypalAvailable: true, verifiedBusiness: true })).toEqual(["paypal", "invoice"])
  })

  it("allows cash on delivery in either channel when the region offers it", () => {
    expect(allowedPaymentMethods({ ...none, channel: "consumer", codAvailable: true })).toEqual(["cod"])
    expect(allowedPaymentMethods({ ...none, channel: "business", codAvailable: true, verifiedBusiness: true })).toEqual(["cod", "invoice"])
  })

  it("allows nothing for a cart outside the marketplace channels", () => {
    const all = { paypalAvailable: true, codAvailable: true, verifiedBusiness: true }
    expect(allowedPaymentMethods({ ...all, channel: undefined })).toEqual([])
    expect(allowedPaymentMethods({ ...all, channel: null })).toEqual([])
  })
})
