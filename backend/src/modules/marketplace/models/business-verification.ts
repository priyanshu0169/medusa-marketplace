import { model } from "@medusajs/framework/utils"

/**
 * A customer's application to buy as a verified business (GSTIN checked by gstin.ts). A customer may have several
 * records over time (rejected, then reapplied); at most one is pending or approved, enforced in the workflow.
 */
export const BusinessVerification = model.define("business_verification", {
  id: model.id({ prefix: "bver" }).primaryKey(),
  customer_id: model.text().index(),
  legal_name: model.text(),
  gstin: model.text(),
  state_code: model.text(),
  status: model.enum(["pending", "approved", "rejected"]).default("pending"),
  note: model.text().nullable(),
  reviewed_by: model.text().nullable(),
  reviewed_at: model.dateTime().nullable(),
})
