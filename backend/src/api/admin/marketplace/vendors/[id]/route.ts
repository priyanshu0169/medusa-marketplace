import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { resolveMarketplace } from "../../../../../workflows/marketplace/utils"
import { UpdateVendorBody } from "../../validators"
import { vendorProductIds } from "../../../../../modules/catalog-search/indexer"
import { scheduleReindex } from "../../../../../modules/catalog-search/refresh"

/** Demo controls: vendor status and the mock adapter's simulation mode. */
export async function POST(req: MedusaRequest<UpdateVendorBody>, res: MedusaResponse) {
  const marketplace = resolveMarketplace(req.scope)
  const vendor = await marketplace.retrieveVendor(req.params.id)
  const { status, simulation_mode } = req.validatedBody

  const updated = await marketplace.updateVendors({
    id: vendor.id,
    ...(status ? { status } : {}),
    ...(simulation_mode
      ? { adapter_config: { ...(vendor.adapter_config ?? {}), simulation_mode } }
      : {}),
  })
  // A status change shows or hides the vendor's products in search.
  if (status && status !== vendor.status) scheduleReindex(req.scope, await vendorProductIds(req.scope, vendor.id))
  res.json({ vendor: updated })
}
