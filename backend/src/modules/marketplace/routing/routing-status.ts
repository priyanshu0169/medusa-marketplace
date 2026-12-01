export type SuborderStatus = "pending" | "accepted" | "rejected" | "needs_review"
export type RoutingStatus =
  | "routed"
  | "needs_review"
  | "awaiting_vendors"
  | "partially_failed"
  | "failed"

/**
 * Parent order status derived from its independent suborder statuses.
 * An unknown outcome (needs_review) outranks a vendor that simply hasn't
 * decided yet (pending), because only the former needs operator action.
 */
export function deriveRoutingStatus(statuses: SuborderStatus[]): RoutingStatus {
  if (statuses.every((s) => s === "accepted")) return "routed"
  if (statuses.some((s) => s === "needs_review")) return "needs_review"
  if (statuses.some((s) => s === "pending")) return "awaiting_vendors"
  return statuses.some((s) => s === "accepted") ? "partially_failed" : "failed"
}
