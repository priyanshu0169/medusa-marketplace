import { BaseMockVendorAdapter } from "./base-mock-adapter"
import { VendorOrderRequest } from "./types"

/** Vendor A — simulated JSON REST order API. */
export class MockVendorAAdapter extends BaseMockVendorAdapter {
  protected readonly displayName = "Mock Vendor A"
  protected readonly externalIdPrefix = "VA"

  protected buildPayload(request: VendorOrderRequest) {
    return {
      client_reference: request.idempotencyKey,
      marketplace_order: request.marketplaceOrderId,
      lines: request.items.map((item) => ({
        sku: item.vendorSku,
        qty: item.quantity,
        unit_price: item.unitPrice,
      })),
    }
  }
}

/** Vendor B — simulated EDI-style purchase order (X12 850-like segments). */
export class MockVendorBAdapter extends BaseMockVendorAdapter {
  protected readonly displayName = "Mock Vendor B"
  protected readonly externalIdPrefix = "VB-PO"

  protected buildPayload(request: VendorOrderRequest) {
    return {
      transaction_set: "850",
      po_number: request.idempotencyKey,
      segments: [
        `BEG*00*SA*${request.marketplaceOrderId}`,
        ...request.items.map(
          (item, i) => `PO1*${i + 1}*${item.quantity}*EA*${item.unitPrice.toFixed(2)}**VP*${item.vendorSku}`
        ),
        `CTT*${request.items.length}`,
      ],
    }
  }
}

/** Vendor C — simulated CSV batch upload; enforces a per-line stock limit. */
export class MockVendorCAdapter extends BaseMockVendorAdapter {
  protected readonly displayName = "Mock Vendor C"
  protected readonly externalIdPrefix = "VC"

  get maxQuantityPerLine() {
    return Number(this.deps.config.max_quantity_per_line ?? 5)
  }

  protected buildPayload(request: VendorOrderRequest) {
    const rows = request.items.map(
      (item) => `${item.vendorSku},${item.quantity},${Math.round(item.unitPrice * 100)}`
    )
    return {
      filename: `${request.idempotencyKey}.csv`,
      csv: ["sku,quantity,unit_price_cents", ...rows].join("\n"),
    }
  }

  protected evaluate(request: VendorOrderRequest) {
    const overLimit = request.items.filter((i) => i.quantity > this.maxQuantityPerLine)
    if (overLimit.length) {
      return `Mock Vendor C rejected: insufficient stock for ${overLimit
        .map((i) => `${i.vendorSku} (qty ${i.quantity} > ${this.maxQuantityPerLine})`)
        .join(", ")}`
    }
    return null
  }
}
