import { model } from "@medusajs/framework/utils"
import { Vendor } from "./vendor"
import { VendorSuborderItem } from "./vendor-suborder-item"
import { VendorSubmission } from "./vendor-submission"

/**
 * One suborder per vendor represented in a parent order. The unique
 * (order_id, vendor_id) index guarantees the split can't produce duplicates,
 * and idempotency_key is the stable key sent to the vendor on every attempt.
 */
export const VendorSuborder = model
  .define("vendor_suborder", {
    id: model.id({ prefix: "vso" }).primaryKey(),
    order_id: model.text(),
    reference: model.text(),
    idempotency_key: model.text().unique(),
    status: model
      .enum(["pending", "accepted", "rejected", "needs_review"])
      .default("pending"),
    external_order_id: model.text().nullable(),
    status_message: model.text().nullable(),
    currency_code: model.text(),
    subtotal: model.bigNumber(),
    vendor_payout: model.bigNumber(),
    marketplace_fee: model.bigNumber(),
    vendor: model.belongsTo(() => Vendor, { mappedBy: "suborders" }),
    items: model.hasMany(() => VendorSuborderItem, { mappedBy: "suborder" }),
    submissions: model.hasMany(() => VendorSubmission, { mappedBy: "suborder" }),
  })
  .indexes([{ on: ["order_id", "vendor_id"], unique: true }])
  .cascades({ delete: ["items", "submissions"] })
