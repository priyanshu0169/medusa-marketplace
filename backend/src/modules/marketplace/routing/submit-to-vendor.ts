import { VendorAdapter, VendorOrderRequest, VendorTimeoutError } from "../adapters/types"

export type SubmissionAttempt = {
  action: "submit" | "lookup" | "vendor_decision"
  outcome: "accepted" | "rejected" | "needs_review" | "pending" | "not_found"
  externalOrderId?: string
  message?: string
  requestPayload?: unknown
}

export type SubmissionOutcome = {
  status: "accepted" | "rejected" | "needs_review" | "pending"
  externalOrderId?: string
  message?: string
  attempts: SubmissionAttempt[]
}

const describeError = (e: unknown) =>
  e instanceof VendorTimeoutError
    ? `${e.message}. Not resubmitted automatically; use "Retry" to reconcile.`
    : `Vendor adapter error: ${(e as Error)?.message ?? String(e)}`

/**
 * Submits a suborder exactly once. A timeout or unexpected error leaves the
 * outcome unknown, so the suborder goes to needs_review instead of being
 * resubmitted blindly (which could create a duplicate order at the vendor).
 */
export async function submitToVendor(
  adapter: VendorAdapter,
  request: VendorOrderRequest
): Promise<SubmissionOutcome> {
  try {
    const result = await adapter.submitOrder(request)
    return {
      status: result.status,
      externalOrderId: result.externalOrderId,
      message: result.message,
      attempts: [
        {
          action: "submit",
          outcome: result.status,
          externalOrderId: result.externalOrderId,
          message: result.message,
          requestPayload: result.requestPayload,
        },
      ],
    }
  } catch (e) {
    const message = describeError(e)
    return {
      status: "needs_review",
      message,
      attempts: [
        {
          action: "submit",
          outcome: "needs_review",
          message,
          requestPayload: e instanceof VendorTimeoutError ? e.requestPayload : undefined,
        },
      ],
    }
  }
}

/**
 * Safe retry for a suborder whose previous outcome is unknown:
 *  1. ask the vendor if it already holds an order for this idempotency key;
 *  2. if it does, adopt that result (no new order is placed);
 *  3. only if it doesn't, resubmit with the SAME idempotency key.
 */
export async function retryVendorSubmission(
  adapter: VendorAdapter,
  request: VendorOrderRequest
): Promise<SubmissionOutcome> {
  const attempts: SubmissionAttempt[] = []

  if (adapter.lookupOrder) {
    try {
      const existing = await adapter.lookupOrder(request)
      if (existing) {
        const message = `Vendor already had this order (idempotency key ${request.idempotencyKey}); no resubmission.`
        attempts.push({
          action: "lookup",
          outcome: existing.status,
          externalOrderId: existing.externalOrderId,
          message,
        })
        return {
          status: existing.status,
          externalOrderId: existing.externalOrderId,
          message: existing.message ?? message,
          attempts,
        }
      }
      attempts.push({ action: "lookup", outcome: "not_found", message: "Vendor has no order for this key" })
    } catch (e) {
      const message = describeError(e)
      attempts.push({ action: "lookup", outcome: "needs_review", message })
      return { status: "needs_review", message, attempts }
    }
  }

  const submitted = await submitToVendor(adapter, request)
  return { ...submitted, attempts: [...attempts, ...submitted.attempts] }
}
