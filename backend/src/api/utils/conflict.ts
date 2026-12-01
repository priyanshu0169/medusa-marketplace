import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MarketplaceConflict } from "../../workflows/marketplace/business-verification"

/**
 * Wraps a route handler so a MarketplaceConflict becomes 409 with its own message and code. (Medusa's CONFLICT
 * error type also answers 409, but replaces the message with a generic retry hint.)
 */
export function withConflicts<Req extends MedusaRequest>(handler: (req: Req, res: MedusaResponse) => Promise<void>) {
  return async (req: Req, res: MedusaResponse) => {
    try {
      await handler(req, res)
    } catch (e) {
      if (e instanceof MarketplaceConflict) {
        res.status(409).json({ type: "conflict", code: e.code, message: e.message })
        return
      }
      throw e
    }
  }
}
