import { MedusaContainer } from "@medusajs/framework/types"
import { MedusaError, Modules } from "@medusajs/framework/utils"
import { createStep, createWorkflow, StepResponse, transform, WorkflowResponse } from "@medusajs/framework/workflows-sdk"
import { linkCustomersToCustomerGroupStep } from "@medusajs/medusa/core-flows"
import { validateGstin } from "../../modules/marketplace/gstin"
import { resolveMarketplace } from "./utils"

/** A state conflict the route answers with 409 and this message (Medusa's own CONFLICT replaces the message). */
export class MarketplaceConflict extends Error {
  constructor(message: string, readonly code: string) {
    super(message)
  }
}

export type BusinessApplicationInput = { customer_id: string; legal_name: string; gstin: string; state: string }

/**
 * Creates a pending application. At most one pending or approved application per customer: the check and the
 * insert run under a lock on the customer, so two parallel submissions can't both pass.
 */
export async function submitBusinessVerification(container: MedusaContainer, input: BusinessApplicationInput) {
  const check = validateGstin(input.gstin, input.state)
  if (!check.ok) throw new MedusaError(MedusaError.Types.INVALID_DATA, check.error)

  const locking = container.resolve(Modules.LOCKING)
  const marketplace = resolveMarketplace(container)
  return locking.execute(
    `business-verification:${input.customer_id}`,
    async () => {
      const open = await marketplace.listBusinessVerifications({ customer_id: input.customer_id, status: ["pending", "approved"] as any })
      if (open.length) {
        throw new MarketplaceConflict(
          open[0].status === "approved" ? "Your business is already verified" : "Your application is already being reviewed",
          "business_verification_exists"
        )
      }
      return marketplace.createBusinessVerifications({
        customer_id: input.customer_id,
        legal_name: input.legal_name.trim(),
        gstin: check.gstin,
        state_code: check.stateCode,
        status: "pending",
      })
    },
    { timeout: 10 }
  )
}

export type ReviewBusinessVerificationInput = {
  id: string
  decision: "approve" | "reject"
  note?: string
  reviewed_by?: string
  group_id: string
}

const reviewBusinessVerificationStep = createStep(
  "review-business-verification",
  async (input: ReviewBusinessVerificationInput, { container }) => {
    const marketplace = resolveMarketplace(container)
    const [record] = await marketplace.listBusinessVerifications({ id: input.id })
    if (!record) throw new MedusaError(MedusaError.Types.NOT_FOUND, `Business verification ${input.id} not found`)
    if (record.status !== "pending") {
      throw new MarketplaceConflict(`This application is already ${record.status}`, "business_verification_reviewed")
    }
    const updated = await marketplace.updateBusinessVerifications({
      id: record.id,
      status: input.decision === "approve" ? "approved" : "rejected",
      note: input.note?.trim() || null,
      reviewed_by: input.reviewed_by ?? null,
      reviewed_at: new Date(),
    })
    return new StepResponse(updated, {
      id: record.id,
      status: record.status,
      note: record.note,
      reviewed_by: record.reviewed_by,
      reviewed_at: record.reviewed_at,
    })
  },
  async (previous, { container }) => {
    if (previous) await resolveMarketplace(container).updateBusinessVerifications(previous as any)
  }
)

/** Admin decision. Approval adds the customer to "Verified businesses"; rejection removes them if present. */
export const reviewBusinessVerificationWorkflow = createWorkflow(
  "review-business-verification",
  (input: ReviewBusinessVerificationInput) => {
    const record = reviewBusinessVerificationStep(input)
    const membership = transform({ input, record }, ({ input, record }) =>
      input.decision === "approve"
        ? { id: input.group_id, add: [record.customer_id], remove: [] as string[] }
        : { id: input.group_id, add: [] as string[], remove: [record.customer_id] }
    )
    linkCustomersToCustomerGroupStep(membership)
    return new WorkflowResponse(record)
  }
)

/** The fields shown to the customer and the admin. */
export const verificationView = (v: any) => ({
  id: v.id,
  customer_id: v.customer_id,
  legal_name: v.legal_name,
  gstin: v.gstin,
  state_code: v.state_code,
  status: v.status,
  note: v.note ?? null,
  reviewed_at: v.reviewed_at ?? null,
  created_at: v.created_at,
})
