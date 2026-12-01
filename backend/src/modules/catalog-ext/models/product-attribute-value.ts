import { model } from "@medusajs/framework/utils"

/** A product's typed value for one attribute definition. Exactly one of the value columns is set. */
export const ProductAttributeValue = model
  .define("product_attribute_value", {
    id: model.id({ prefix: "attrval" }).primaryKey(),
    product_id: model.text().index(),
    attribute_definition_id: model.text().index(),
    value_text: model.text().nullable(),
    value_number: model.float().nullable(),
    value_boolean: model.boolean().nullable(),
  })
  .indexes([{ on: ["product_id", "attribute_definition_id"], unique: true }])
