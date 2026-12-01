import { MedusaService } from "@medusajs/framework/utils"
import { BusinessVerification } from "./models/business-verification"
import { MarketplaceOrder } from "./models/marketplace-order"
import { TenantConfig } from "./models/tenant-config"
import { Vendor } from "./models/vendor"
import { VendorOffer } from "./models/vendor-offer"
import { VendorSubmission } from "./models/vendor-submission"
import { VendorSuborder } from "./models/vendor-suborder"
import { VendorSuborderItem } from "./models/vendor-suborder-item"

class MarketplaceModuleService extends MedusaService({
  Vendor,
  VendorOffer,
  MarketplaceOrder,
  VendorSuborder,
  VendorSuborderItem,
  VendorSubmission,
  TenantConfig,
  BusinessVerification,
}) {}

export default MarketplaceModuleService
