import { MedusaService } from "@medusajs/framework/utils"
import type { MockVendorEndpoint, MockVendorRecord } from "../marketplace/adapters/types"
import { MockVendorOrder } from "./models/mock-vendor-order"

class MockVendorModuleService
  extends MedusaService({ MockVendorOrder })
  implements MockVendorEndpoint
{
  async placeOrder(record: MockVendorRecord) {
    const existing = await this.findOrder(record.vendorId, record.idempotencyKey)
    if (existing) {
      return { record: existing, duplicate: true }
    }
    await this.createMockVendorOrders({
      vendor_id: record.vendorId,
      idempotency_key: record.idempotencyKey,
      external_order_id: record.externalOrderId,
      status: record.status,
      message: record.message ?? null,
      payload: record.payload as Record<string, unknown>,
    })
    return { record, duplicate: false }
  }

  async findOrder(vendorId: string, idempotencyKey: string): Promise<MockVendorRecord | null> {
    const [row] = await this.listMockVendorOrders({
      vendor_id: vendorId,
      idempotency_key: idempotencyKey,
    })
    if (!row) {
      return null
    }
    return {
      vendorId: row.vendor_id,
      idempotencyKey: row.idempotency_key,
      externalOrderId: row.external_order_id,
      status: row.status,
      message: row.message,
      payload: row.payload,
    }
  }
}

export default MockVendorModuleService
