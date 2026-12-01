import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { searchProducts } from "../../../../modules/catalog-search/engine"
import { parseSearchParams } from "../../../../modules/catalog-search/query"
import { requestChannelIds } from "../catalog-helpers"

/**
 * Product search over the read model (D11): query with typo correction, filters, facets, sort and pagination,
 * limited to the publishable key's sales channel.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const parsed = parseSearchParams(req.query as Record<string, unknown>)
  if (!parsed.ok) throw new MedusaError(MedusaError.Types.INVALID_DATA, parsed.error)
  res.json(await searchProducts(req.scope, parsed.params, requestChannelIds(req)[0]))
}
