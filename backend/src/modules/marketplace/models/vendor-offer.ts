import { model } from "@medusajs/framework/utils"
import { Vendor } from "./vendor"

/**
 * A vendor's sellable offer. It is linked 1:1 to a Medusa product variant
 * (see src/links/product-variant-vendor-offer.ts); the buyer price lives in
 * Medusa's native pricing module, the vendor's reference price lives here.
 */
export const VendorOffer = model.define("vendor_offer", {
  id: model.id({ prefix: "voff" }).primaryKey(),
  vendor_sku: model.text(),
  reference_price: model.bigNumber(),
  active: model.boolean().default(true),
  vendor: model.belongsTo(() => Vendor, { mappedBy: "offers" }),
})
