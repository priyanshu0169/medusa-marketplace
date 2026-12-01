/**
 * Category-specific product attributes, framework-free.
 *
 * A category's effective attributes are its own definitions plus those of every ancestor. A key is defined once on
 * a path from the root to a leaf, so effective sets never contain two definitions with the same key.
 */

export const ATTRIBUTE_TYPES = ["text", "number", "boolean", "enum"] as const
export type AttributeType = (typeof ATTRIBUTE_TYPES)[number]

export type AttributeDefinitionLike = {
  id: string
  category_id: string
  key: string
  label: string
  type: AttributeType
  unit?: string | null
  options?: string[] | null
  is_required: boolean
  is_filterable?: boolean
  sort?: number | null
}

export type CategoryNodeLike = { id: string; parent_category_id: string | null }

export const TEXT_MAX = 200
export const KEY_FORMAT = /^[a-z][a-z0-9_]{0,39}$/

/** The category and its ancestors, nearest first. Stops on unknown ids and cycles. */
export function categoryChain(categoryId: string, byId: Map<string, CategoryNodeLike>): string[] {
  const chain: string[] = []
  let current: string | null | undefined = categoryId
  while (current && byId.has(current) && !chain.includes(current)) {
    chain.push(current)
    current = byId.get(current)!.parent_category_id
  }
  return chain
}

/** Ids of every descendant of a category (not the category itself). */
export function descendantIds(categoryId: string, categories: CategoryNodeLike[]): string[] {
  const children = new Map<string, string[]>()
  for (const c of categories) {
    if (!c.parent_category_id) continue
    children.set(c.parent_category_id, [...(children.get(c.parent_category_id) ?? []), c.id])
  }
  const out: string[] = []
  const queue = [...(children.get(categoryId) ?? [])]
  while (queue.length) {
    const id = queue.shift()!
    if (out.includes(id) || id === categoryId) continue
    out.push(id)
    queue.push(...(children.get(id) ?? []))
  }
  return out
}

/** Effective definitions for a category chain (nearest first): root's first, then by sort and key. */
export function effectiveAttributes<D extends AttributeDefinitionLike>(chain: string[], definitions: D[]): D[] {
  const depth = new Map(chain.map((id, i) => [id, chain.length - i]))
  return definitions
    .filter((d) => depth.has(d.category_id))
    .sort(
      (a, b) =>
        depth.get(a.category_id)! - depth.get(b.category_id)! ||
        (a.sort ?? 0) - (b.sort ?? 0) ||
        a.key.localeCompare(b.key)
    )
}

/**
 * Whether defining `key` on `categoryId` would clash with a definition on an ancestor, the category itself or a
 * descendant. Returns the clashing definition, if any.
 */
export function findKeyConflict<D extends AttributeDefinitionLike>(
  categoryId: string,
  key: string,
  categories: CategoryNodeLike[],
  definitions: D[]
): D | undefined {
  const byId = new Map(categories.map((c) => [c.id, c]))
  const related = new Set([...categoryChain(categoryId, byId), categoryId, ...descendantIds(categoryId, categories)])
  return definitions.find((d) => d.key === key && related.has(d.category_id))
}

/** Checks a definition's own shape (key format, enum options). Returns an error message or null. */
export function definitionError(input: {
  key: string
  type: string
  options?: string[] | null
  label?: string
}): string | null {
  if (!KEY_FORMAT.test(input.key ?? "")) return "key must start with a letter and use lower-case letters, digits and _ (at most 40)"
  if (!(ATTRIBUTE_TYPES as readonly string[]).includes(input.type)) return `type must be one of ${ATTRIBUTE_TYPES.join(", ")}`
  if (input.type === "enum") {
    const opts = input.options ?? []
    if (!opts.length) return "enum attributes need at least one option"
    if (new Set(opts).size !== opts.length) return "enum options must be unique"
    if (opts.some((o) => typeof o !== "string" || !o.trim())) return "enum options must be non-empty text"
  } else if (input.options?.length) {
    return "only enum attributes take options"
  }
  return null
}

export type TypedAttributeValue = {
  attribute_definition_id: string
  key: string
  value_text: string | null
  value_number: number | null
  value_boolean: boolean | null
}

export type AttributeValidation =
  | { ok: true; values: TypedAttributeValue[] }
  | { ok: false; errors: string[] }

const isBlank = (v: unknown) => v === undefined || v === null || (typeof v === "string" && v.trim() === "")

function typed(def: AttributeDefinitionLike, raw: unknown): TypedAttributeValue | string {
  const base = { attribute_definition_id: def.id, key: def.key, value_text: null, value_number: null, value_boolean: null }
  switch (def.type) {
    case "number": {
      // Numbers from JSON, or numeric text from CSV uploads.
      const n = typeof raw === "number" ? raw : typeof raw === "string" && /^-?\d+(\.\d+)?$/.test(raw.trim()) ? Number(raw) : NaN
      return Number.isFinite(n) ? { ...base, value_number: n } : `${def.key} must be a number`
    }
    case "boolean": {
      const b = raw === true || raw === "true" ? true : raw === false || raw === "false" ? false : null
      return b === null ? `${def.key} must be true or false` : { ...base, value_boolean: b }
    }
    case "enum": {
      const s = typeof raw === "string" ? raw.trim() : raw
      return typeof s === "string" && (def.options ?? []).includes(s)
        ? { ...base, value_text: s }
        : `${def.key} must be one of ${(def.options ?? []).join(", ")}`
    }
    case "text": {
      const s = typeof raw === "string" ? raw.trim() : ""
      return s && s.length <= TEXT_MAX ? { ...base, value_text: s } : `${def.key} must be text of 1 to ${TEXT_MAX} characters`
    }
  }
}

/**
 * Validates submitted values against a category's effective definitions. Blank optional values are dropped;
 * required ones must be present; unknown keys are refused. All errors are reported together.
 */
export function validateAttributeValues(
  effective: AttributeDefinitionLike[],
  input: Record<string, unknown> | null | undefined
): AttributeValidation {
  const values = input ?? {}
  const byKey = new Map(effective.map((d) => [d.key, d]))
  const errors: string[] = []
  for (const key of Object.keys(values)) {
    if (!byKey.has(key)) errors.push(`Unknown attribute ${key}`)
  }
  const out: TypedAttributeValue[] = []
  for (const def of effective) {
    const raw = values[def.key]
    if (isBlank(raw)) {
      if (def.is_required) errors.push(`${def.key} is required`)
      continue
    }
    const r = typed(def, raw)
    if (typeof r === "string") errors.push(r)
    else out.push(r)
  }
  return errors.length ? { ok: false, errors } : { ok: true, values: out }
}

/** A stored value back in its natural JS type. */
export function attributeValue(v: { value_text?: string | null; value_number?: number | null; value_boolean?: boolean | null }) {
  return v.value_number ?? v.value_boolean ?? v.value_text ?? null
}
