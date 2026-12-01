import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { reviewVendorWorkflow } from "../../../../../../workflows/marketplace/review-vendor"
import { ReviewVendorBody } from "../../../validators"
import { vendorProductIds } from "../../../../../../modules/catalog-search/indexer"
import { scheduleReindex } from "../../../../../../modules/catalog-search/refresh"

/** Approve (activate + publish products) or reject a vendor application. */
export async function POST(req: MedusaRequest<ReviewVendorBody>, res: MedusaResponse) {
  const { result } = await reviewVendorWorkflow(req.scope).run({
    input: { vendor_id: req.params.id, decision: req.validatedBody.decision, note: req.validatedBody.note },
  })
  scheduleReindex(req.scope, await vendorProductIds(req.scope, req.params.id))
  res.json(result)
}
