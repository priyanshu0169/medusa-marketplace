import { defineLink } from "@medusajs/framework/utils"
import ProductModule from "@medusajs/medusa/product"
import MarketplaceModule from "../modules/marketplace"

// The vendor that owns a product (one owner); a vendor owns many products.
export default defineLink({ linkable: ProductModule.linkable.product, isList: true }, MarketplaceModule.linkable.vendor)
