import { AuthenticatedMedusaRequest, MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError, Modules } from "@medusajs/framework/utils"
import { reindexProducts } from "../../../../../../modules/catalog-search/indexer"
import {
  authorName,
  hasPurchased,
  productReviews,
  resolveEngagement,
  ReviewSort,
  reviewView,
  visibleProduct,
} from "../../../../../../modules/engagement/helpers"
import { requestChannelIds } from "../../../catalog-helpers"
import { CreateReviewBody, UpdateReviewBody } from "../../../validators"

const SORTS: ReviewSort[] = ["newest", "highest", "lowest"]

/** Published reviews with a summary; a signed-in customer also gets their own review (any status) as `mine`. */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const { productId } = await visibleProduct(req.scope, req.params.handle, requestChannelIds(req)[0])
  const sortRaw = String(req.query.sort ?? "newest")
  const sort = (SORTS as string[]).includes(sortRaw) ? (sortRaw as ReviewSort) : "newest"
  const page = Math.min(Math.max(1, Number.parseInt(String(req.query.page ?? "1"), 10) || 1), 500)
  const result = await productReviews(req.scope, productId, sort, page)
  const customerId = (req as AuthenticatedMedusaRequest).auth_context?.actor_id
  const [mine] = customerId ? await resolveEngagement(req.scope).listReviews({ product_id: productId, customer_id: customerId }) : []
  res.json({ ...result, mine: mine ? { ...reviewView(mine), status: mine.status } : null })
}

/** Rate and review a product, once per customer. Verified purchase is detected from the customer's orders. */
export async function POST(req: AuthenticatedMedusaRequest<CreateReviewBody>, res: MedusaResponse) {
  const customerId = req.auth_context.actor_id
  const { productId, vendorId } = await visibleProduct(req.scope, req.params.handle, requestChannelIds(req)[0])
  const engagement = resolveEngagement(req.scope)
  if ((await engagement.listReviews({ product_id: productId, customer_id: customerId })).length) {
    res.status(409).json({ type: "conflict", code: "review_exists", message: "You've already reviewed this product. Edit your review instead." })
    return
  }
  const customer = await req.scope.resolve(Modules.CUSTOMER).retrieveCustomer(customerId)
  const body = req.validatedBody
  let review
  try {
    review = await engagement.createReviews({
      product_id: productId,
      customer_id: customerId,
      vendor_id: vendorId,
      rating: body.rating,
      title: body.title || null,
      body: body.body || null,
      author_name: authorName(customer.first_name, customer.last_name),
      verified_purchase: await hasPurchased(req.scope, customerId, productId),
    })
  } catch (e) {
    // Two submissions at once: the unique index keeps one.
    if (/unique|duplicate/i.test((e as Error).message)) {
      res.status(409).json({ type: "conflict", code: "review_exists", message: "You've already reviewed this product." })
      return
    }
    throw e
  }
  await reindexProducts(req.scope, [productId])
  res.status(201).json({ review: reviewView(review) })
}

async function ownReview(req: AuthenticatedMedusaRequest) {
  const { productId } = await visibleProduct(req.scope, req.params.handle, requestChannelIds(req)[0])
  const [review] = await resolveEngagement(req.scope).listReviews({ product_id: productId, customer_id: req.auth_context.actor_id })
  if (!review) throw new MedusaError(MedusaError.Types.NOT_FOUND, "You haven't reviewed this product")
  return { productId, review }
}

/** Edit your own review. */
export async function PATCH(req: AuthenticatedMedusaRequest<UpdateReviewBody>, res: MedusaResponse) {
  const { productId, review } = await ownReview(req)
  const body = req.validatedBody
  const updated = await resolveEngagement(req.scope).updateReviews({
    id: review.id,
    ...(body.rating !== undefined ? { rating: body.rating } : {}),
    ...(body.title !== undefined ? { title: body.title || null } : {}),
    ...(body.body !== undefined ? { body: body.body || null } : {}),
  })
  await reindexProducts(req.scope, [productId])
  res.json({ review: reviewView(updated) })
}

/** Delete your own review. */
export async function DELETE(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const { productId, review } = await ownReview(req)
  await resolveEngagement(req.scope).deleteReviews(review.id)
  await reindexProducts(req.scope, [productId])
  res.json({ id: review.id, deleted: true })
}
