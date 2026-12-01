import { MedusaService } from "@medusajs/framework/utils"
import { Review } from "./models/review"
import { WishlistItem } from "./models/wishlist-item"

/** Shopper engagement: product reviews and wishlists. */
class EngagementModuleService extends MedusaService({ Review, WishlistItem }) {}

export default EngagementModuleService
