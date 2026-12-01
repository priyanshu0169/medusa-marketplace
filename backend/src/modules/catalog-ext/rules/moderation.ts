/**
 * Product moderation, framework-free. Medusa's product status mirrors the moderation status, so only approved
 * products are published (and therefore visible in the Store API).
 */

export const MODERATION_STATUSES = ["draft", "pending", "approved", "rejected", "changes_requested"] as const
export type ModerationStatus = (typeof MODERATION_STATUSES)[number]

export const ADMIN_DECISIONS = ["approve", "reject", "request_changes"] as const
export type AdminDecision = (typeof ADMIN_DECISIONS)[number]
export type ModerationAction = "submit" | AdminDecision | "edit_moderated"

/** Fields whose change sends an approved product back to review. Price, stock and description are not among them. */
export const MODERATED_FIELDS = ["title", "category", "brand", "attributes", "images"] as const
export type ModeratedField = (typeof MODERATED_FIELDS)[number]

export type Transition = { ok: true; status: ModerationStatus } | { ok: false; error: string }

const DECISION_STATUS: Record<AdminDecision, ModerationStatus> = {
  approve: "approved",
  reject: "rejected",
  request_changes: "changes_requested",
}

export function nextModerationState(current: ModerationStatus, action: ModerationAction): Transition {
  switch (action) {
    case "submit":
      return ["draft", "rejected", "changes_requested"].includes(current)
        ? { ok: true, status: "pending" }
        : { ok: false, error: `A product that is ${current.replace("_", " ")} can't be submitted` }
    case "approve":
    case "reject":
    case "request_changes":
      return current === "pending"
        ? { ok: true, status: DECISION_STATUS[action] }
        : { ok: false, error: `Only pending products can be reviewed; this one is ${current.replace("_", " ")}` }
    case "edit_moderated":
      // Approved products go back to review; others keep their status (a rejected product is resubmitted explicitly).
      return { ok: true, status: current === "approved" ? "pending" : current }
  }
}

/** Medusa product status for a moderation status. */
export function productStatusFor(status: ModerationStatus): "draft" | "proposed" | "published" | "rejected" {
  switch (status) {
    case "approved":
      return "published"
    case "pending":
      return "proposed"
    case "rejected":
      return "rejected"
    default:
      return "draft"
  }
}

/** Reason rules: reject and request_changes need at least 3 characters. Returns an error or null. */
export function decisionReasonError(decision: AdminDecision, reason: string | null | undefined): string | null {
  if (decision === "approve") return null
  return (reason ?? "").trim().length >= 3 ? null : "A reason of at least 3 characters is required"
}

const stable = (v: unknown): string =>
  Array.isArray(v)
    ? `[${v.map(stable).join(",")}]`
    : v && typeof v === "object"
      ? `{${Object.keys(v as object)
          .sort()
          .map((k) => `${k}:${stable((v as any)[k])}`)
          .join(",")}}`
      : JSON.stringify(v ?? null)

/**
 * Moderated fields that a patch actually changes. A field absent from the patch (undefined) is unchanged.
 * `current` and `patch` use the same shapes: title string, category handle/id, brand slug/id, attributes record,
 * images as a list of URLs.
 */
export function changedModeratedFields(
  current: Partial<Record<ModeratedField, unknown>>,
  patch: Partial<Record<ModeratedField, unknown>>
): ModeratedField[] {
  return MODERATED_FIELDS.filter((f) => patch[f] !== undefined && stable(patch[f]) !== stable(current[f]))
}
