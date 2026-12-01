import { defineLink } from "@medusajs/framework/utils"
import ProductModule from "@medusajs/medusa/product"
import MarketplaceModule from "../modules/marketplace"

// Each sellable product variant is one vendor offer (vendor SKU + reference price).
export default defineLink(
  ProductModule.linkable.productVariant,
  MarketplaceModule.linkable.vendorOffer
)
