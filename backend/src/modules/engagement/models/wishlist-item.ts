import { model } from "@medusajs/framework/utils"

/** A product a customer saved for later. */
export const WishlistItem = model
  .define("wishlist_item", {
    id: model.id({ prefix: "wish" }).primaryKey(),
    customer_id: model.text().index(),
    product_id: model.text().index(),
  })
  .indexes([{ on: ["customer_id", "product_id"], unique: true, where: "deleted_at IS NULL" }])
