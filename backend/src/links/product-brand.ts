import { defineLink } from "@medusajs/framework/utils"
import ProductModule from "@medusajs/medusa/product"
import CatalogExtModule from "../modules/catalog-ext"

// A product belongs to at most one brand; a brand has many products.
export default defineLink({ linkable: ProductModule.linkable.product, isList: true }, CatalogExtModule.linkable.brand)
