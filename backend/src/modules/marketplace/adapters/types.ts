/**
 * Common contract between the order router and vendor integrations.
 * Covers submit, accept, reject and timeout, plus three additions:
 *  - `requestPayload` so the vendor-specific payload can be audited,
 *  - `lookupOrder` so a retry can ask the vendor whether it already has an
 *    order for an idempotency key before resubmitting (no blind duplicates), and
 *  - status `pending` for vendors that decide later (the vendor portal).
 */
export type VendorOrderRequest = {
  idempotencyKey: string
  marketplaceOrderId: string
  vendorId: string
  items: Array<{ vendorSku: string; quantity: number; unitPrice: number }>
}

export type VendorOrderResult = {
  accepted: boolean
  externalOrderId?: string
  status: "accepted" | "rejected" | "needs_review" | "pending"
  message?: string
  requestPayload?: unknown
}

export interface VendorAdapter {
  submitOrder(request: VendorOrderRequest): Promise<VendorOrderResult>
  lookupOrder?(request: VendorOrderRequest): Promise<VendorOrderResult | null>
}

/** Thrown when the vendor didn't answer in time; the outcome is unknown. */
export class VendorTimeoutError extends Error {
  constructor(message: string, public readonly requestPayload?: unknown) {
    super(message)
    this.name = "VendorTimeoutError"
  }
}

/**
 * Stand-in for the vendors' own order-intake systems. Idempotent on
 * (vendorId, idempotencyKey): placing the same key twice returns the first
 * record. Implemented by the mock-vendor module (Postgres) and in-memory in tests.
 */
export type MockVendorRecord = {
  vendorId: string
  idempotencyKey: string
  externalOrderId: string
  status: "accepted" | "rejected"
  message?: string | null
  payload: unknown
}

export interface MockVendorEndpoint {
  placeOrder(record: MockVendorRecord): Promise<{ record: MockVendorRecord; duplicate: boolean }>
  findOrder(vendorId: string, idempotencyKey: string): Promise<MockVendorRecord | null>
}

export type SimulationMode = "accept" | "reject" | "timeout" | "unavailable"

export type VendorAdapterDeps = {
  endpoint: MockVendorEndpoint
  /** Non-secret adapter config from the vendor registry (Vendor.adapter_config). */
  config: Record<string, unknown>
}
