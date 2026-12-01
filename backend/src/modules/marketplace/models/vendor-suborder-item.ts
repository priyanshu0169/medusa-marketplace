import { model } from "@medusajs/framework/utils"
import { VendorSuborder } from "./vendor-suborder"

/**
 * Price/fee snapshot of an order line at checkout time, so later catalog or
 * commission changes never alter an existing order.
 */
export const VendorSuborderItem = model.define("vendor_suborder_item", {
  id: model.id({ prefix: "vsoitem" }).primaryKey(),
  line_item_id: model.text(),
  product_title: model.text(),
  variant_id: model.text(),
  vendor_offer_id: model.text(),
  vendor_sku: model.text(),
  quantity: model.number(),
  unit_price: model.bigNumber(),
  reference_price: model.bigNumber(),
  commission_rate: model.float(),
  line_total: model.bigNumber(),
  vendor_payout: model.bigNumber(),
  marketplace_fee: model.bigNumber(),
  suborder: model.belongsTo(() => VendorSuborder, { mappedBy: "items" }),
})
