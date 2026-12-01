import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { vendorProfile } from "../../../../../modules/catalog-search/engine"
import { requestChannelIds } from "../../catalog-helpers"

/** Public profile of an active vendor; any other vendor answers 404. No economics. */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const profile = await vendorProfile(req.scope, req.params.code, requestChannelIds(req)[0])
  if (!profile) throw new MedusaError(MedusaError.Types.NOT_FOUND, `Seller ${req.params.code} not found`)
  res.json({ vendor: profile })
}
