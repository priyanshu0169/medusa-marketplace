import { model } from "@medusajs/framework/utils"

/** A product brand. Products link to at most one brand (src/links/product-brand.ts). */
export const Brand = model.define("brand", {
  id: model.id({ prefix: "brand" }).primaryKey(),
  name: model.text().searchable(),
  slug: model.text().unique(),
  description: model.text().nullable(),
  is_active: model.boolean().default(true),
  metadata: model.json().nullable(),
})
