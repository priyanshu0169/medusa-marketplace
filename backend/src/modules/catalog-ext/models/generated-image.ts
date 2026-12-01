import { model } from "@medusajs/framework/utils"

/** A generated placeholder image uploaded once through the File module and reused by its key. */
export const GeneratedImage = model.define("generated_image", {
  id: model.id({ prefix: "gimg" }).primaryKey(),
  key: model.text().unique(),
  file_id: model.text(),
  url: model.text(),
})
