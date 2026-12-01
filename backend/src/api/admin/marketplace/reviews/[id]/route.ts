import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { reindexProducts } from "../../../../../modules/catalog-search/indexer"
import { resolveEngagement, reviewView } from "../../../../../modules/engagement/helpers"
import { ReviewStatusBody } from "../../validators"

/** Hide or restore a review; ratings in search and on the product page follow. */
export async function POST(req: MedusaRequest<ReviewStatusBody>, res: MedusaResponse) {
  const engagement = resolveEngagement(req.scope)
  const [review] = await engagement.listReviews({ id: req.params.id })
  if (!review) throw new MedusaError(MedusaError.Types.NOT_FOUND, `Review ${req.params.id} not found`)
  const updated = await engagement.updateReviews({ id: review.id, status: req.validatedBody.status })
  await reindexProducts(req.scope, [review.product_id])
  res.json({ review: { ...reviewView(updated), status: updated.status } })
}
