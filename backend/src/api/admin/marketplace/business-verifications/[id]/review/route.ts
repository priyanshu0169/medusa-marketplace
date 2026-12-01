import { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError, Modules } from "@medusajs/framework/utils"
import {
  MarketplaceConflict,
  reviewBusinessVerificationWorkflow,
  verificationView,
} from "../../../../../../workflows/marketplace/business-verification"
import { resolveMarketplace } from "../../../../../../workflows/marketplace/utils"
import { ensureVerifiedBusinessGroup } from "../../../../../../workflows/marketplace/verified-business"
import { withConflicts } from "../../../../../utils/conflict"
import { ReviewBusinessVerificationBody } from "../../../validators"

/**
 * Approve (the customer joins "Verified businesses") or reject (the customer leaves it) a pending application.
 *
 * The state check and the workflow run under a lock on the application. Of two concurrent reviews, the second waits
 * for the first, then finds the application already reviewed and answers 409. (Checking only inside the workflow
 * isn't enough: an error class thrown in a step doesn't survive the workflow engine, so it would surface as 500.)
 */
export const POST = withConflicts(async (req: AuthenticatedMedusaRequest<ReviewBusinessVerificationBody>, res: MedusaResponse) => {
  const group = await ensureVerifiedBusinessGroup(req.scope)
  const result = await req.scope.resolve(Modules.LOCKING).execute(
    `business-verification-review:${req.params.id}`,
    async () => {
      const [record] = await resolveMarketplace(req.scope).listBusinessVerifications({ id: req.params.id })
      if (!record) throw new MedusaError(MedusaError.Types.NOT_FOUND, `Business verification ${req.params.id} not found`)
      if (record.status !== "pending") {
        throw new MarketplaceConflict(`This application is already ${record.status}`, "business_verification_reviewed")
      }
      const { result } = await reviewBusinessVerificationWorkflow(req.scope).run({
        input: { id: req.params.id, ...req.validatedBody, reviewed_by: req.auth_context?.actor_id, group_id: group.id },
      })
      return result
    },
    { timeout: 30 }
  )
  res.json({ business_verification: verificationView(result) })
})
