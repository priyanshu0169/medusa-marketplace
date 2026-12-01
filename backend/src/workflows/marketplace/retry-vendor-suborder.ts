import {
  createStep,
  createWorkflow,
  StepResponse,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk"
import { MedusaError } from "@medusajs/framework/utils"
import { VENDOR_PORTAL_ADAPTER } from "../../modules/marketplace/adapters/vendor-portal-adapter"
import { retryVendorSubmission } from "../../modules/marketplace/routing/submit-to-vendor"
import {
  buildVendorRequest,
  persistOutcome,
  refreshRoutingStatus,
  resolveMarketplace,
  resolveVendorAdapter,
  retrieveSuborderForSubmission,
} from "./utils"

const RETRYABLE = ["pending", "needs_review"]

/**
 * Reconciles a suborder whose outcome is unknown (e.g. after a timeout):
 * look the idempotency key up at the vendor first, resubmit with the same key
 * only if the vendor doesn't have it. Rejected suborders are final in this PoC.
 */
export const retryVendorSuborderStep = createStep(
  "retry-vendor-suborder",
  async ({ suborder_id }: { suborder_id: string }, { container }) => {
    const marketplace = resolveMarketplace(container)
    const suborder = await retrieveSuborderForSubmission(marketplace, suborder_id)

    if (!RETRYABLE.includes(suborder.status)) {
      throw new MedusaError(
        MedusaError.Types.NOT_ALLOWED,
        `Suborder is ${suborder.status}; only ${RETRYABLE.join("/")} suborders can be retried`
      )
    }
    if (suborder.vendor.adapter_type === VENDOR_PORTAL_ADAPTER) {
      throw new MedusaError(
        MedusaError.Types.NOT_ALLOWED,
        "This vendor decides in the vendor portal; there is nothing to retry"
      )
    }

    const adapter = resolveVendorAdapter(container, suborder.vendor)
    const outcome = await retryVendorSubmission(adapter, buildVendorRequest(suborder))
    await persistOutcome(marketplace, suborder, outcome)
    const routing_status = await refreshRoutingStatus(marketplace, suborder.order_id)

    return new StepResponse({ suborder_id, status: outcome.status, routing_status })
  }
)

export const retryVendorSuborderWorkflow = createWorkflow(
  "retry-vendor-suborder",
  (input: { suborder_id: string }) => {
    return new WorkflowResponse(retryVendorSuborderStep(input))
  }
)
