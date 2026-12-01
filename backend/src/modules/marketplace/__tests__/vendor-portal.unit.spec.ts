import { vendorAdapterRegistry } from "../adapters/registry"
import { VendorPortalAdapter } from "../adapters/vendor-portal-adapter"
import { deriveRoutingStatus } from "../routing/routing-status"
import { describeShortages, findShortages } from "../routing/stock-check"
import { submitToVendor } from "../routing/submit-to-vendor"
import { InMemoryVendorEndpoint } from "./in-memory-endpoint"

describe("vendor portal adapter", () => {
  it("is resolved from the registry like any other integration", () => {
    expect(
      vendorAdapterRegistry.resolve("vendor-portal", { endpoint: new InMemoryVendorEndpoint(), config: {} })
    ).toBeInstanceOf(VendorPortalAdapter)
  })

  it("delivers the suborder to the portal and leaves it pending for the vendor", async () => {
    const outcome = await submitToVendor(new VendorPortalAdapter(), {
      idempotencyKey: "order_1:cedar",
      marketplaceOrderId: "order_1",
      vendorId: "ven_cedar",
      items: [{ vendorSku: "CDR-BTL-750", quantity: 2, unitPrice: 13.5 }],
    })
    expect(outcome.status).toBe("pending")
    expect(outcome.externalOrderId).toBeUndefined()
    expect(outcome.attempts).toEqual([expect.objectContaining({ action: "submit", outcome: "pending" })])
  })
})

describe("parent routing status", () => {
  it.each([
    [["accepted", "accepted"], "routed"],
    [["accepted", "pending"], "awaiting_vendors"],
    [["pending", "needs_review"], "needs_review"],
    [["accepted", "rejected"], "partially_failed"],
    [["rejected", "rejected"], "failed"],
    [["rejected", "pending"], "awaiting_vendors"],
  ] as const)("%j → %s", (statuses, expected) => {
    expect(deriveRoutingStatus([...statuses])).toBe(expected)
  })
})

describe("stock check before a vendor may accept", () => {
  const line = (vendorSku: string, quantity: number, inStock: number | null) => ({
    vendorSku,
    productTitle: vendorSku,
    quantity,
    inStock,
  })

  it("allows accepting when every line is covered", () => {
    expect(findShortages([line("A", 2, 2), line("B", 1, 40)])).toEqual([])
  })

  it("flags short lines and lines with no inventory record", () => {
    const shortages = findShortages([line("MAT", 6, 5), line("BTL", 1, 40), line("GHOST", 1, null)])
    expect(shortages.map((s) => [s.vendorSku, s.missing])).toEqual([
      ["MAT", 1],
      ["GHOST", 1],
    ])
    expect(describeShortages(shortages)).toBe("MAT: ordered 6, in stock 5; GHOST: ordered 1, in stock 0")
  })
})
