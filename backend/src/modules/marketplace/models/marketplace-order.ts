import { model } from "@medusajs/framework/utils"

/**
 * Marketplace-specific extension of a native Medusa order (the parent order).
 * Holds the illustrative fee allocation and the overall vendor routing state.
 */
export const MarketplaceOrder = model.define("marketplace_order", {
  id: model.id({ prefix: "mpord" }).primaryKey(),
  order_id: model.text().unique(),
  order_display_id: model.number().nullable(),
  customer_id: model.text().nullable(),
  buyer_email: model.text().nullable(),
  channel: model.text().nullable(),
  tenant_slug: model.text().nullable(),
  currency_code: model.text(),
  buyer_total: model.bigNumber(),
  vendor_payout_total: model.bigNumber(),
  marketplace_fee_total: model.bigNumber(),
  routing_status: model
    .enum(["pending", "awaiting_vendors", "routed", "partially_failed", "failed", "needs_review"])
    .default("pending"),
})
