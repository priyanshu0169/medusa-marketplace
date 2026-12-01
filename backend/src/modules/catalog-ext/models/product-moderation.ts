import { model } from "@medusajs/framework/utils"

/** Review state of a vendor product. Medusa's product status mirrors it (rules/moderation.ts). */
export const ProductModeration = model.define("product_moderation", {
  id: model.id({ prefix: "pmod" }).primaryKey(),
  product_id: model.text().unique(),
  vendor_id: model.text().index().nullable(),
  status: model.enum(["draft", "pending", "approved", "rejected", "changes_requested"]).default("pending"),
  reason: model.text().nullable(),
  submitted_at: model.dateTime().nullable(),
  reviewed_at: model.dateTime().nullable(),
  reviewed_by: model.text().nullable(),
})
