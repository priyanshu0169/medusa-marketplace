import { allocateLine, buyerPriceFromReference, sumAllocations } from "../pricing"

describe("marketplace pricing model", () => {
  it("turns a $100 reference price into $110 buyer / $90 vendor / $20 marketplace", () => {
    const buyerPrice = buyerPriceFromReference(100)
    expect(buyerPrice).toBe(110)

    const allocation = allocateLine({
      unitPrice: buyerPrice,
      referencePrice: 100,
      quantity: 1,
      commissionRate: 0.1,
    })
    expect(allocation).toEqual({ lineTotal: 110, vendorPayout: 90, marketplaceFee: 20 })
  })

  it("scales with quantity and always reconciles to the buyer total", () => {
    const lines = [
      { unitPrice: 13.2, referencePrice: 12, quantity: 3, commissionRate: 0.1 },
      { unitPrice: 16.5, referencePrice: 15, quantity: 7, commissionRate: 0.1 },
      { unitPrice: 33, referencePrice: 30, quantity: 1, commissionRate: 0.15 },
    ].map(allocateLine)

    const total = sumAllocations(lines)
    expect(total.lineTotal).toBeCloseTo(13.2 * 3 + 16.5 * 7 + 33, 10)
    expect(Math.round((total.vendorPayout + total.marketplaceFee) * 100)).toBe(
      Math.round(total.lineTotal * 100)
    )
  })

  it("rounds to whole cents without drifting", () => {
    const a = allocateLine({ unitPrice: 0.11, referencePrice: 0.1, quantity: 3, commissionRate: 0.333 })
    expect(Math.round((a.vendorPayout + a.marketplaceFee) * 100)).toBe(Math.round(a.lineTotal * 100))
    expect(Number.isInteger(Math.round(a.vendorPayout * 100))).toBe(true)
  })

  it("rejects invalid quantities and commission rates", () => {
    expect(() => allocateLine({ unitPrice: 10, referencePrice: 9, quantity: 0, commissionRate: 0.1 })).toThrow()
    expect(() => allocateLine({ unitPrice: 10, referencePrice: 9, quantity: 1.5, commissionRate: 0.1 })).toThrow()
    expect(() => allocateLine({ unitPrice: 10, referencePrice: 9, quantity: 1, commissionRate: 1 })).toThrow()
  })
})
