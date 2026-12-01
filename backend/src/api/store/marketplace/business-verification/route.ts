import { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import {
  MarketplaceConflict,
  submitBusinessVerification,
  verificationView,
} from "../../../../workflows/marketplace/business-verification"
import { resolveMarketplace } from "../../../../workflows/marketplace/utils"
import { isVerifiedBusiness } from "../../../../workflows/marketplace/verified-business"
import { BusinessVerificationBody } from "../validators"

/** The signed-in customer's latest application (or null) and whether they are a verified business. */
export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const customerId = req.auth_context.actor_id
  const [latest] = await resolveMarketplace(req.scope).listBusinessVerifications(
    { customer_id: customerId },
    { order: { created_at: "DESC" }, take: 1 }
  )
  res.json({
    application: latest ? verificationView(latest) : null,
    verified: await isVerifiedBusiness(req.scope, customerId),
  })
}

/** Apply for verification: legal name, GSTIN and state (the GSTIN is checked on the server). */
export async function POST(req: AuthenticatedMedusaRequest<BusinessVerificationBody>, res: MedusaResponse) {
  try {
    const record = await submitBusinessVerification(req.scope, { customer_id: req.auth_context.actor_id, ...req.validatedBody })
    res.status(201).json({ application: verificationView(record) })
  } catch (e) {
    if (e instanceof MarketplaceConflict) {
      res.status(409).json({ type: "conflict", code: e.code, message: e.message })
      return
    }
    throw e
  }
}
