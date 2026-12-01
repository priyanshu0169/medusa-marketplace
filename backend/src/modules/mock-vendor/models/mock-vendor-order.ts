import { model } from "@medusajs/framework/utils"

/**
 * What the (simulated) vendor's own system has received. Lives in a separate
 * module from the marketplace so it behaves like an external system: the
 * marketplace only reaches it through a vendor adapter.
 */
export const MockVendorOrder = model
  .define("mock_vendor_order", {
    id: model.id({ prefix: "mvo" }).primaryKey(),
    vendor_id: model.text(),
    idempotency_key: model.text(),
    external_order_id: model.text(),
    status: model.enum(["accepted", "rejected"]),
    message: model.text().nullable(),
    payload: model.json(),
  })
  .indexes([{ on: ["vendor_id", "idempotency_key"], unique: true }])
