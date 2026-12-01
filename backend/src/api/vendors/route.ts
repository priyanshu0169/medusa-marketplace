import { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { createVendorAccountWorkflow } from "../../workflows/marketplace/create-vendor-account"
import { RegisterVendorBody } from "./validators"

/**
 * Step 2 of vendor sign-up. Step 1 is Medusa's own
 * POST /auth/vendor/emailpass/register, which returns a registration token.
 * This route creates the vendor (status: onboarding) for that auth identity.
 */
export async function POST(req: AuthenticatedMedusaRequest<RegisterVendorBody>, res: MedusaResponse) {
  if (req.auth_context.actor_id) {
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "This login already belongs to a vendor")
  }
  const { result: vendor } = await createVendorAccountWorkflow(req.scope).run({
    input: { auth_identity_id: req.auth_context.auth_identity_id, vendor: req.validatedBody },
  })
  res.status(201).json({ vendor: { id: vendor.id, code: vendor.code, name: vendor.name, status: vendor.status } })
}
