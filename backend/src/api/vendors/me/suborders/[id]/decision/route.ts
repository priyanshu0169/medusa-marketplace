import { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { vendorDecideSuborderWorkflow } from "../../../../../../workflows/marketplace/vendor-decide-suborder"
import { VendorDecisionBody } from "../../../../validators"

export async function POST(req: AuthenticatedMedusaRequest<VendorDecisionBody>, res: MedusaResponse) {
  const { result } = await vendorDecideSuborderWorkflow(req.scope).run({
    input: {
      vendor_id: req.auth_context.actor_id,
      suborder_id: req.params.id,
      decision: req.validatedBody.decision,
      reason: req.validatedBody.reason,
    },
  })
  res.json(result)
}
