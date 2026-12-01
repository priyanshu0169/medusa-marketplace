import { MockVendorAAdapter, MockVendorBAdapter, MockVendorCAdapter } from "../adapters/mock-vendor-adapters"
import { UnknownVendorAdapterError, vendorAdapterRegistry } from "../adapters/registry"
import { VendorOrderRequest } from "../adapters/types"
import { retryVendorSubmission, submitToVendor } from "../routing/submit-to-vendor"
import { InMemoryVendorEndpoint } from "./in-memory-endpoint"

const request = (vendorId: string, quantity = 1): VendorOrderRequest => ({
  idempotencyKey: `order_123:${vendorId}`,
  marketplaceOrderId: "order_123",
  vendorId,
  items: [{ vendorSku: "SKU-1", quantity, unitPrice: 90 }],
})

describe("vendor adapter registry", () => {
  const endpoint = new InMemoryVendorEndpoint()

  it.each([
    ["mock-vendor-a", MockVendorAAdapter],
    ["mock-vendor-b", MockVendorBAdapter],
    ["mock-vendor-c", MockVendorCAdapter],
  ])("resolves %s from vendor configuration", (adapterType, cls) => {
    expect(vendorAdapterRegistry.resolve(adapterType, { endpoint, config: {} })).toBeInstanceOf(cls)
  })

  it("throws for an unregistered adapter type instead of guessing", () => {
    expect(() => vendorAdapterRegistry.resolve("mock-vendor-z", { endpoint, config: {} })).toThrow(
      UnknownVendorAdapterError
    )
  })

  it("each adapter builds its own payload and a distinct, deterministic external ID", async () => {
    const results = await Promise.all(
      ["mock-vendor-a", "mock-vendor-b", "mock-vendor-c"].map((type) =>
        vendorAdapterRegistry.resolve(type, { endpoint: new InMemoryVendorEndpoint(), config: {} }).submitOrder(request(type))
      )
    )
    expect(results.map((r) => r.externalOrderId!.split("-")[0])).toEqual(["VA", "VB", "VC"])
    expect(new Set(results.map((r) => r.externalOrderId)).size).toBe(3)
    expect(results[0].requestPayload).toHaveProperty("lines")
    expect(results[1].requestPayload).toHaveProperty("transaction_set", "850")
    expect(results[2].requestPayload).toHaveProperty("csv")

    const again = await new MockVendorAAdapter({ endpoint: new InMemoryVendorEndpoint(), config: {} }).submitOrder(
      request("mock-vendor-a")
    )
    expect(again.externalOrderId).toBe(results[0].externalOrderId)
  })
})

describe("submission outcomes", () => {
  it("accepted", async () => {
    const adapter = new MockVendorAAdapter({ endpoint: new InMemoryVendorEndpoint(), config: {} })
    const outcome = await submitToVendor(adapter, request("ven_a"))
    expect(outcome.status).toBe("accepted")
    expect(outcome.externalOrderId).toMatch(/^VA-[0-9A-F]{8}$/)
  })

  it("Vendor C rejects a line above its stock limit (partial-failure path)", async () => {
    const adapter = new MockVendorCAdapter({ endpoint: new InMemoryVendorEndpoint(), config: { max_quantity_per_line: 5 } })
    const outcome = await submitToVendor(adapter, request("ven_c", 6))
    expect(outcome.status).toBe("rejected")
    expect(outcome.message).toMatch(/insufficient stock/)
  })

  it("simulated rejection mode", async () => {
    const adapter = new MockVendorBAdapter({ endpoint: new InMemoryVendorEndpoint(), config: { simulation_mode: "reject" } })
    expect((await submitToVendor(adapter, request("ven_b"))).status).toBe("rejected")
  })
})

describe("timeout handling and safe retry (no duplicate vendor orders)", () => {
  it("timeout after the vendor received the order → needs_review, retry adopts the existing order", async () => {
    const endpoint = new InMemoryVendorEndpoint()
    const config: Record<string, unknown> = { simulation_mode: "timeout" }
    const adapter = new MockVendorBAdapter({ endpoint, config })

    const first = await submitToVendor(adapter, request("ven_b"))
    expect(first.status).toBe("needs_review")
    expect(first.externalOrderId).toBeUndefined()
    expect(endpoint.records).toHaveLength(1)

    // Retry even while the vendor is still "slow": lookup finds the order.
    const retry = await retryVendorSubmission(adapter, request("ven_b"))
    expect(retry.status).toBe("accepted")
    expect(retry.externalOrderId).toBe(endpoint.records[0].externalOrderId)
    expect(retry.attempts.map((a) => a.action)).toEqual(["lookup"])
    expect(endpoint.records).toHaveLength(1)
    expect(endpoint.placeCalls).toBe(1)
  })

  it("vendor unavailable → needs_review; retry resubmits with the same key once it is back", async () => {
    const endpoint = new InMemoryVendorEndpoint()
    const config: Record<string, unknown> = { simulation_mode: "unavailable" }
    const adapter = new MockVendorAAdapter({ endpoint, config })

    expect((await submitToVendor(adapter, request("ven_a"))).status).toBe("needs_review")
    expect(endpoint.records).toHaveLength(0)

    const stillDown = await retryVendorSubmission(adapter, request("ven_a"))
    expect(stillDown.status).toBe("needs_review")
    expect(endpoint.records).toHaveLength(0)

    config.simulation_mode = "accept"
    const recovered = await retryVendorSubmission(adapter, request("ven_a"))
    expect(recovered.status).toBe("accepted")
    expect(recovered.attempts.map((a) => `${a.action}:${a.outcome}`)).toEqual(["lookup:not_found", "submit:accepted"])
    expect(endpoint.records).toHaveLength(1)
    expect(endpoint.records[0].idempotencyKey).toBe("order_123:ven_a")

    // A further retry never creates a second vendor order.
    await retryVendorSubmission(adapter, request("ven_a"))
    expect(endpoint.records).toHaveLength(1)
  })

  it("unexpected adapter errors also go to needs_review, never auto-resubmitted", async () => {
    const outcome = await submitToVendor(
      { submitOrder: async () => { throw new Error("socket hang up") } },
      request("ven_x")
    )
    expect(outcome.status).toBe("needs_review")
    expect(outcome.attempts).toHaveLength(1)
  })
})
