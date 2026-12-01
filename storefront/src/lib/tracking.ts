/*
 * Tracking timeline of one seller package (design §6): Placed, Confirmed by seller (or Cancelled by seller), Shipped,
 * Delivered. Shipping and delivery stay upcoming until fulfilment exists (Phase 3).
 *
 * Framework-free so `node --test` runs src/lib/tracking.test.ts directly.
 */

export type TrackingStep = { key: string; label: string; state: "done" | "current" | "upcoming" | "cancelled"; at: string | null; note?: string }

export function trackingSteps(input: { status: string; placedAt: string; decidedAt?: string | null; message?: string | null }): TrackingStep[] {
  const placed: TrackingStep = { key: "placed", label: "Placed", state: "done", at: input.placedAt }
  if (input.status === "rejected") {
    return [
      placed,
      { key: "cancelled", label: "Cancelled by seller", state: "cancelled", at: input.decidedAt ?? null, note: input.message ?? undefined },
    ]
  }
  const confirmed = input.status === "accepted"
  return [
    placed,
    confirmed
      ? { key: "confirmed", label: "Confirmed by seller", state: "done", at: input.decidedAt ?? null }
      : { key: "confirmed", label: "Confirmed by seller", state: "current", at: null, note: "Waiting for the seller to confirm" },
    { key: "shipped", label: "Shipped", state: confirmed ? "current" : "upcoming", at: null },
    { key: "delivered", label: "Delivered", state: "upcoming", at: null },
  ]
}
