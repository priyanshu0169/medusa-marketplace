import { model } from "@medusajs/framework/utils"

/**
 * Marketplace data for a Medusa product category: HSN code, simulated GST slab (basis points: 0, 500, 1200,
 * 1800 or 2800) and a featured flag. Categories without a record inherit from their nearest ancestor.
 */
export const CategoryMeta = model.define("category_meta", {
  id: model.id({ prefix: "catm" }).primaryKey(),
  category_id: model.text().unique(),
  hsn_code: model.text().nullable(),
  gst_rate_bps: model.number().default(1800),
  is_featured: model.boolean().default(false),
})
