/**
 * Pure parts of product search (no database access), unit-tested: parameter parsing, filter and sort SQL fragments,
 * facet definitions and query-word handling. search/engine.ts executes them. SQL fragments use knex `?` bindings.
 */

export const SORTS = ["relevance", "price_asc", "price_desc", "newest", "rating", "popular"] as const
export type Sort = (typeof SORTS)[number]
export const MAX_LIMIT = 48
export const DEFAULT_LIMIT = 24

/** Price bands for the INR price facet, in rupees: [min, max) with null as open. */
export const PRICE_BANDS: Array<{ key: string; label: string; min: number | null; max: number | null }> = [
  { key: "0-500", label: "Under ₹500", min: null, max: 500 },
  { key: "500-1000", label: "₹500 – ₹1,000", min: 500, max: 1000 },
  { key: "1000-2500", label: "₹1,000 – ₹2,500", min: 1000, max: 2500 },
  { key: "2500-5000", label: "₹2,500 – ₹5,000", min: 2500, max: 5000 },
  { key: "5000-10000", label: "₹5,000 – ₹10,000", min: 5000, max: 10000 },
  { key: "10000-25000", label: "₹10,000 – ₹25,000", min: 10000, max: 25000 },
  { key: "25000-50000", label: "₹25,000 – ₹50,000", min: 25000, max: 50000 },
  { key: "50000-", label: "Over ₹50,000", min: 50000, max: null },
]
export const RATING_STEPS = [4, 3, 2, 1]

export type SearchParams = {
  q: string | null
  category: string | null
  brand: string[]
  vendor: string[]
  price_min: number | null
  price_max: number | null
  rating: number | null
  in_stock: boolean
  attrs: Record<string, string[]>
  handles: string[] | null
  sort: Sort
  page: number
  limit: number
}

export type Parsed = { ok: true; params: SearchParams } | { ok: false; error: string }

const SLUG = /^[a-z0-9][a-z0-9-]{0,119}$/
const KEY = /^[a-z][a-z0-9_]{0,39}$/
const list = (v: unknown): string[] =>
  (Array.isArray(v) ? v : v === undefined || v === null || v === "" ? [] : [v])
    .flatMap((x) => String(x).split(","))
    .map((x) => x.trim())
    .filter(Boolean)

function number(v: unknown, name: string, min: number, max: number, integer = false): number | null | string {
  if (v === undefined || v === null || v === "") return null
  const n = Number(Array.isArray(v) ? v[0] : v)
  if (!Number.isFinite(n) || n < min || n > max || (integer && !Number.isInteger(n))) return `${name} must be a${integer ? " whole" : ""} number from ${min} to ${max}`
  return n
}

/** Validates the query string of GET /store/marketplace/search. Unknown parameters are ignored. */
export function parseSearchParams(query: Record<string, unknown>): Parsed {
  const qRaw = Array.isArray(query.q) ? query.q[0] : query.q
  const q = typeof qRaw === "string" && qRaw.trim() ? qRaw.trim().slice(0, 120) : null

  const sortRaw = (Array.isArray(query.sort) ? query.sort[0] : query.sort) ?? "relevance"
  if (!(SORTS as readonly string[]).includes(String(sortRaw))) return { ok: false, error: `sort must be one of ${SORTS.join(", ")}` }

  const page = number(query.page, "page", 1, 1000, true)
  if (typeof page === "string") return { ok: false, error: page }
  const limit = number(query.limit, "limit", 1, MAX_LIMIT, true)
  if (typeof limit === "string") return { ok: false, error: limit }
  const price_min = number(query.price_min, "price_min", 0, 100_000_000)
  if (typeof price_min === "string") return { ok: false, error: price_min }
  const price_max = number(query.price_max, "price_max", 0, 100_000_000)
  if (typeof price_max === "string") return { ok: false, error: price_max }
  if (price_min !== null && price_max !== null && price_min > price_max) return { ok: false, error: "price_min must not exceed price_max" }
  const rating = number(query.rating, "rating", 1, 5)
  if (typeof rating === "string") return { ok: false, error: rating }

  const category = list(query.category)[0] ?? null
  const brand = list(query.brand)
  const vendor = list(query.vendor)
  for (const [name, values] of [["category", category ? [category] : []], ["brand", brand], ["vendor", vendor]] as const) {
    if (values.some((v) => !SLUG.test(v))) return { ok: false, error: `${name} must be a handle or code` }
  }

  const attrs: Record<string, string[]> = {}
  for (const [k, v] of Object.entries(query)) {
    if (!k.startsWith("attr.")) continue
    const key = k.slice(5)
    if (!KEY.test(key)) return { ok: false, error: `attr.${key} isn't a valid attribute key` }
    const values = list(v).map((x) => x.slice(0, 200))
    if (values.length) attrs[key] = values
  }

  const handles = query.handles === undefined ? null : list(query.handles).slice(0, 48)
  if (handles && handles.some((h) => !SLUG.test(h))) return { ok: false, error: "handles must be product handles" }

  const stock = Array.isArray(query.in_stock) ? query.in_stock[0] : query.in_stock
  return {
    ok: true,
    params: {
      q,
      category,
      brand,
      vendor,
      price_min,
      price_max,
      rating,
      in_stock: stock === "true" || stock === "1",
      attrs,
      handles,
      sort: sortRaw as Sort,
      page: (page as number | null) ?? 1,
      limit: (limit as number | null) ?? DEFAULT_LIMIT,
    },
  }
}

/** Query words: lower case, accents kept for unaccent in SQL, split on anything that isn't a letter or digit. */
export function queryWords(q: string | null): string[] {
  if (!q) return []
  return q
    .toLowerCase()
    // Letters, combining marks (Devanagari vowel signs) and digits form words.
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter((w) => w.length > 0)
    .slice(0, 8)
}

/** Joins corrected words back into a query and reports whether anything changed. */
export function applyCorrections(words: string[], corrected: Array<string | null>): { query: string; changed: boolean } {
  const out = words.map((w, i) => corrected[i] || w)
  return { query: out.join(" "), changed: out.some((w, i) => w !== words[i]) }
}

export type Facet = "category" | "brand" | "vendor" | "price" | "rating" | "in_stock" | `attr.${string}`
export type Fragment = { sql: string; bindings: unknown[] }

/** A text match: the WHERE predicate plus the tsquery it uses, which relevance ranking reuses. */
export type TextMatch = Fragment & { tsquery: Fragment }

/** The tsquery for a (corrected) query: all words (`and`) or any word (`or`). */
export function tsQuery(query: string, mode: "and" | "or"): Fragment {
  return mode === "and"
    ? { sql: `websearch_to_tsquery('english', unaccent(?))`, bindings: [query] }
    : {
        sql: `to_tsquery('english', coalesce(nullif(array_to_string(tsvector_to_array(to_tsvector('english', unaccent(?))), ' | '), ''), 'xxnomatchxx'))`,
        bindings: [query],
      }
}

/** The text predicate for a (corrected) query. */
export function textMatch(query: string, mode: "and" | "or"): TextMatch {
  const tsquery = tsQuery(query, mode)
  return { sql: `document @@ ${tsquery.sql}`, bindings: tsquery.bindings, tsquery }
}

/**
 * WHERE clause for the channel, an optional text match and every filter except `exclude` (a facet leaves out its own
 * filter so its counts show what widening the choice would give).
 */
export function whereClause(params: SearchParams, channelId: string, text: Fragment | null, exclude?: Facet): Fragment {
  const parts: string[] = [`channel_ids @> array[?]::text[]`]
  const bindings: unknown[] = [channelId]
  const add = (sql: string, ...b: unknown[]) => {
    parts.push(sql)
    bindings.push(...b)
  }
  if (text) add(text.sql, ...text.bindings)
  if (params.handles) add(`handle = any(?::text[])`, params.handles)
  if (params.category && exclude !== "category") {
    add(`category_ids @> array[(select id from product_category where handle = ? and deleted_at is null limit 1)]::text[]`, params.category)
  }
  if (params.brand.length && exclude !== "brand") add(`brand_slug = any(?::text[])`, params.brand)
  if (params.vendor.length && exclude !== "vendor") add(`vendor_code = any(?::text[])`, params.vendor)
  if (exclude !== "price") {
    if (params.price_min !== null) add(`min_price >= ?`, params.price_min)
    if (params.price_max !== null) add(`min_price <= ?`, params.price_max)
  }
  if (params.rating !== null && exclude !== "rating") add(`rating >= ?`, params.rating)
  if (params.in_stock && exclude !== "in_stock") add(`in_stock`)
  for (const [key, values] of Object.entries(params.attrs)) {
    if (exclude === `attr.${key}`) continue
    add(`(attributes ->> ?) = any(?::text[])`, key, values)
  }
  return { sql: parts.join(" and "), bindings }
}

/** ORDER BY with the product id as the final tie-break, so pages never repeat or skip a product. */
export function orderClause(params: SearchParams, text: TextMatch | null): Fragment {
  if (params.handles && params.sort === "relevance" && !text) {
    return { sql: `array_position(?::text[], handle), product_id`, bindings: [params.handles] }
  }
  switch (params.sort) {
    case "price_asc":
      return { sql: `min_price asc, product_id asc`, bindings: [] }
    case "price_desc":
      return { sql: `min_price desc, product_id asc`, bindings: [] }
    case "newest":
      return { sql: `product_created_at desc, product_id asc`, bindings: [] }
    case "rating":
      return { sql: `rating desc, review_count desc, product_id asc`, bindings: [] }
    case "popular":
      return { sql: `sales_count desc, rating desc, product_id asc`, bindings: [] }
    case "relevance":
      if (!text) return { sql: `sales_count desc, rating desc, product_id asc`, bindings: [] }
      // Ranked with the same tsquery as the match, so "any word" results rank by how many words they contain.
      return {
        sql: `ts_rank_cd(document, ${text.tsquery.sql}) desc, sales_count desc, product_id asc`,
        bindings: text.tsquery.bindings,
      }
  }
}

/** Bucket counts for the price facet from rows of {band, count}; every band is returned, zero-count ones included. */
export function priceBandSql(): string {
  return `case ${PRICE_BANDS.map((b) => {
    const cond = [b.min !== null ? `min_price >= ${b.min}` : null, b.max !== null ? `min_price < ${b.max}` : null].filter(Boolean).join(" and ")
    return `when ${cond} then '${b.key}'`
  }).join(" ")} end`
}
