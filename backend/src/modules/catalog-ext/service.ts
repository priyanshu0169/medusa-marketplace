import { MedusaService } from "@medusajs/framework/utils"
import { AttributeDefinition } from "./models/attribute-definition"
import { Brand } from "./models/brand"
import { CategoryMeta } from "./models/category-meta"
import { GeneratedImage } from "./models/generated-image"
import { ProductAttributeValue } from "./models/product-attribute-value"
import { ProductModeration } from "./models/product-moderation"

/** Marketplace catalog data that Medusa's product module doesn't model: brands, taxonomy extras, attributes, moderation. */
class CatalogExtModuleService extends MedusaService({
  Brand,
  CategoryMeta,
  AttributeDefinition,
  ProductAttributeValue,
  ProductModeration,
  GeneratedImage,
}) {}

export default CatalogExtModuleService
