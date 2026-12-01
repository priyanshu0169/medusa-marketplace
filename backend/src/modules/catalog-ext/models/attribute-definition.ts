import { model } from "@medusajs/framework/utils"

/** An attribute that products of a category (and its descendants) carry, e.g. Laptops → ram_gb (number, GB). */
export const AttributeDefinition = model
  .define("attribute_definition", {
    id: model.id({ prefix: "attrdef" }).primaryKey(),
    category_id: model.text().index(),
    key: model.text(),
    label: model.text(),
    type: model.enum(["text", "number", "boolean", "enum"]),
    unit: model.text().nullable(),
    options: model.json().nullable(),
    is_required: model.boolean().default(false),
    is_filterable: model.boolean().default(false),
    sort: model.number().default(0),
  })
  .indexes([{ on: ["category_id", "key"], unique: true }])
