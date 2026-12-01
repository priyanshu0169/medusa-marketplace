import { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { MarketplaceConflict } from "../../../../../../workflows/marketplace/business-verification"
import { transitionProducts } from "../../../../../../workflows/marketplace/product-moderation"
import { resolveMarketplace } from "../../../../../../workflows/marketplace/utils"
import { loadVendorCatalog } from "../../../../../../workflows/marketplace/vendor-catalog"

/** Resubmit a draft, rejected or changes-requested product for review. Another vendor's offer is 404. */
export async function POST(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const vendorId = req.auth_context.actor_id
  const vendor = await resolveMarketplace(req.scope).retrieveVendor(vendorId)
  const item = (await loadVendorCatalog(req.scope, [vendorId]))[vendorId].find((p) => p.offer_id === req.params.offer_id)
  if (!item) throw new MedusaError(MedusaError.Types.NOT_FOUND, `Product ${req.params.offer_id} not found`)
  if (!["active", "onboarding"].includes(vendor.status)) {
    throw new MedusaError(MedusaError.Types.NOT_ALLOWED, `Vendor is ${vendor.status}; the catalog is locked`)
  }
  try {
    await transitionProducts(req.scope, [item.product_id], "submit")
  } catch (e) {
    if (e instanceof MarketplaceConflict) {
      res.status(409).json({ type: "conflict", code: e.code, message: e.message })
      return
    }
    throw e
  }
  const updated = (await loadVendorCatalog(req.scope, [vendorId]))[vendorId].find((p) => p.offer_id === item.offer_id)
  res.json({ product: updated })
}
