import { createHash } from "crypto"
import {
  MockVendorRecord,
  SimulationMode,
  VendorAdapter,
  VendorAdapterDeps,
  VendorOrderRequest,
  VendorOrderResult,
  VendorTimeoutError,
} from "./types"

export function mockExternalOrderId(prefix: string, idempotencyKey: string) {
  const hash = createHash("sha256").update(idempotencyKey).digest("hex")
  return `${prefix}-${hash.slice(0, 8).toUpperCase()}`
}

/**
 * Shared simulation plumbing for the three mock vendors. Subclasses own the
 * vendor-specific parts: payload format, external ID format and business rules.
 *
 * Simulation modes (set per vendor in the admin "Marketplace" page):
 *  - accept:      vendor evaluates the order with its own rules
 *  - reject:      vendor rejects every order
 *  - timeout:     vendor RECEIVES the order but the response is lost
 *  - unavailable: vendor never receives the order (connection timeout)
 */
export abstract class BaseMockVendorAdapter implements VendorAdapter {
  protected abstract readonly displayName: string
  protected abstract readonly externalIdPrefix: string

  constructor(protected readonly deps: VendorAdapterDeps) {}

  protected abstract buildPayload(request: VendorOrderRequest): unknown

  /** Vendor-side acceptance rules; return a rejection message or null. */
  protected evaluate(_request: VendorOrderRequest): string | null {
    return null
  }

  protected get mode(): SimulationMode {
    return (this.deps.config.simulation_mode as SimulationMode) ?? "accept"
  }

  async submitOrder(request: VendorOrderRequest): Promise<VendorOrderResult> {
    const payload = this.buildPayload(request)

    if (this.mode === "unavailable") {
      throw new VendorTimeoutError(
        `${this.displayName} did not respond (connection timed out; order not received)`,
        payload
      )
    }

    const rejection =
      this.mode === "reject"
        ? `${this.displayName} rejected the order (simulated rejection)`
        : this.evaluate(request)

    const { record, duplicate } = await this.deps.endpoint.placeOrder({
      vendorId: request.vendorId,
      idempotencyKey: request.idempotencyKey,
      externalOrderId: mockExternalOrderId(this.externalIdPrefix, request.idempotencyKey),
      status: rejection ? "rejected" : "accepted",
      message: rejection,
      payload,
    })

    if (this.mode === "timeout" && !duplicate) {
      throw new VendorTimeoutError(
        `${this.displayName} received the order but the response timed out`,
        payload
      )
    }

    return { ...this.toResult(record), requestPayload: payload }
  }

  async lookupOrder(request: VendorOrderRequest): Promise<VendorOrderResult | null> {
    if (this.mode === "unavailable") {
      throw new VendorTimeoutError(`${this.displayName} status API did not respond`)
    }
    const record = await this.deps.endpoint.findOrder(request.vendorId, request.idempotencyKey)
    return record ? this.toResult(record) : null
  }

  protected toResult(record: MockVendorRecord): VendorOrderResult {
    return {
      accepted: record.status === "accepted",
      status: record.status,
      externalOrderId: record.externalOrderId,
      message: record.message ?? undefined,
    }
  }
}
