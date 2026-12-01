// Shopper-facing wording for marketplace statuses (the admin keeps the technical names).

type Status = { label: string; tone: "ok" | "info" | "warn" | "bad" | "neutral" }

const PACKAGE: Record<string, Status> = {
  accepted: { label: "Confirmed", tone: "ok" },
  pending: { label: "Waiting for seller", tone: "info" },
  needs_review: { label: "Awaiting seller confirmation", tone: "warn" },
  rejected: { label: "Cancelled by seller", tone: "bad" },
}

const ORDER: Record<string, Status> = {
  routed: { label: "Confirmed", tone: "ok" },
  awaiting_vendors: { label: "Processing", tone: "info" },
  needs_review: { label: "Processing", tone: "info" },
  pending: { label: "Processing", tone: "info" },
  partially_failed: { label: "Partially cancelled", tone: "warn" },
  failed: { label: "Cancelled", tone: "bad" },
}

export const packageStatus = (s: string) => PACKAGE[s] ?? { label: s, tone: "neutral" as const }
export const orderStatus = (s: string | undefined) => (s && ORDER[s]) || { label: "Processing", tone: "info" as const }

/** Status tone to the Badge tone of the design system. */
export const toneBadge = (tone: Status["tone"]) =>
  (({ ok: "success", info: "brand", warn: "warning", bad: "danger", neutral: "neutral" }) as const)[tone]

/** One order in GET /store/marketplace/orders. */
export type OrderSummary = {
  order_id: string
  display_id: number
  created_at: string
  currency_code: string
  buyer_total: number
  routing_status: string
  suborders: Array<{ reference: string; vendor_name: string; status: string }>
}
