import { defineLink } from "@medusajs/framework/utils"
import StockLocationModule from "@medusajs/medusa/stock-location"
import MarketplaceModule from "../modules/marketplace"

// Each vendor keeps its stock in its own stock location, linked to both marketplace sales channels.
export default defineLink(MarketplaceModule.linkable.vendor, StockLocationModule.linkable.stockLocation)
