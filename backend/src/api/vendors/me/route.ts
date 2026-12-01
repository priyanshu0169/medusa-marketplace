import { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { resolveMarketplace } from "../../../workflows/marketplace/utils"

/** The logged-in vendor's profile and onboarding status. */
export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const v = await resolveMarketplace(req.scope).retrieveVendor(req.auth_context.actor_id)
  res.json({
    vendor: {
      id: v.id,
      code: v.code,
      name: v.name,
      status: v.status,
      contact_name: v.contact_name,
      email: v.email,
      phone: v.phone,
      description: v.description,
      integration_type: v.integration_type,
      adapter_type: v.adapter_type,
      commission_rate: v.commission_rate,
      review_note: v.review_note,
      reviewed_at: v.reviewed_at,
      created_at: v.created_at,
    },
  })
}
