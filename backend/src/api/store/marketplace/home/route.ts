import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { homeSections } from "../../../../modules/catalog-search/engine"
import { requestChannelIds } from "../catalog-helpers"

/** Homepage sections for the request's channel, all from catalog data. */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  res.json(await homeSections(req.scope, requestChannelIds(req)[0]))
}
