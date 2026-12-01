import { model } from "@medusajs/framework/utils"
import { VendorSuborder } from "./vendor-suborder"

/**
 * Audit log of every attempt to hand a suborder to its vendor (submit or
 * status lookup), including the vendor-specific payload the adapter built,
 * and of decisions a vendor makes in the vendor portal.
 */
export const VendorSubmission = model.define("vendor_submission", {
  id: model.id({ prefix: "vsub" }).primaryKey(),
  attempt: model.number(),
  action: model.enum(["submit", "lookup", "vendor_decision"]),
  idempotency_key: model.text(),
  outcome: model.enum(["accepted", "rejected", "needs_review", "pending", "not_found"]),
  external_order_id: model.text().nullable(),
  message: model.text().nullable(),
  request_payload: model.json().nullable(),
  suborder: model.belongsTo(() => VendorSuborder, { mappedBy: "submissions" }),
})
