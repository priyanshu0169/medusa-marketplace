import { model } from "@medusajs/framework/utils"

/**
 * A customer's rating (1-5) and optional text for a product, one per customer and product. Published immediately;
 * admins can hide it. `author_name` (first name and last initial) is kept from the time of writing.
 */
export const Review = model
  .define("review", {
    id: model.id({ prefix: "rev" }).primaryKey(),
    product_id: model.text().index(),
    customer_id: model.text().index(),
    vendor_id: model.text().index().nullable(),
    rating: model.number(),
    title: model.text().nullable(),
    body: model.text().nullable(),
    status: model.enum(["published", "hidden"]).default("published"),
    verified_purchase: model.boolean().default(false),
    author_name: model.text(),
    metadata: model.json().nullable(),
  })
  .indexes([{ on: ["product_id", "customer_id"], unique: true, where: "deleted_at IS NULL" }])
