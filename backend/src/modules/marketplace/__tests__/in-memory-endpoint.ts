import { MockVendorEndpoint, MockVendorRecord } from "../adapters/types"

/** In-memory stand-in for the mock-vendor module, used by unit tests. */
export class InMemoryVendorEndpoint implements MockVendorEndpoint {
  records: MockVendorRecord[] = []
  placeCalls = 0

  async placeOrder(record: MockVendorRecord) {
    this.placeCalls++
    const existing = await this.findOrder(record.vendorId, record.idempotencyKey)
    if (existing) {
      return { record: existing, duplicate: true }
    }
    this.records.push(record)
    return { record, duplicate: false }
  }

  async findOrder(vendorId: string, idempotencyKey: string) {
    return (
      this.records.find((r) => r.vendorId === vendorId && r.idempotencyKey === idempotencyKey) ??
      null
    )
  }
}
