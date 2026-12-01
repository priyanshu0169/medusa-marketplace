import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { suggestions } from "../../../../../modules/catalog-search/engine"
import { requestChannelIds } from "../../catalog-helpers"

/** Typeahead suggestions (terms, products, categories) for queries of at least 2 characters. */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const q = String((Array.isArray(req.query.q) ? req.query.q[0] : req.query.q) ?? "")
  res.json(await suggestions(req.scope, q, requestChannelIds(req)[0]))
}
