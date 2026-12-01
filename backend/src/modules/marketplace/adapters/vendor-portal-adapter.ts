import { VendorAdapter, VendorOrderRequest, VendorOrderResult } from "./types"

/**
 * For vendors without an API: the suborder is delivered to the vendor's inbox
 * in the marketplace vendor portal and stays `pending` until the vendor accepts
 * or rejects it there (see workflows/marketplace/vendor-decide-suborder.ts).
 * The inbox is the suborder record itself, so "delivery" needs no side effect.
 */
export class VendorPortalAdapter implements VendorAdapter {
  async submitOrder(request: VendorOrderRequest): Promise<VendorOrderResult> {
    return {
      accepted: false,
      status: "pending",
      message: "Sent to the vendor portal. Waiting for the vendor to accept or reject.",
      requestPayload: {
        channel: "vendor-portal",
        reference: request.idempotencyKey,
        items: request.items.map((i) => ({ sku: i.vendorSku, quantity: i.quantity })),
      },
    }
  }
}

export const VENDOR_PORTAL_ADAPTER = "vendor-portal"
