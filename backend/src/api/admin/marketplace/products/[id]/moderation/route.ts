import { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { moderateProduct } from "../../../../../../workflows/marketplace/product-moderation"
import { withConflicts } from "../../../../../utils/conflict"
import { ModerationDecisionBody } from "../../../catalog-validators"

/**
 * Approve (publish), reject or request changes on a pending product. Reject and request changes need a reason of at
 * least 3 characters; a product that isn't pending answers 409.
 */
export const POST = withConflicts(async (req: AuthenticatedMedusaRequest<ModerationDecisionBody>, res: MedusaResponse) => {
  const { decision, reason } = req.validatedBody
  const moderation = await moderateProduct(req.scope, req.params.id, decision, reason, req.auth_context?.actor_id)
  res.json({ moderation })
})
