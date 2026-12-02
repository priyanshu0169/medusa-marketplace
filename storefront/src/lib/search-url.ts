/*
 * Listing URLs: filters, sort and page live in the query string, using the backend's parameter names
 * (GET /store/marketplace/search), so a listing URL can be shared and the server passes it through unchanged.
 * Multi-value filters (brand, vendor, attr.<key>) are comma-separated in one parameter.
 *
 * Framework-free so `node --test` runs src/lib/search-url.test.ts directly.
 */

export type RawParams = Record<string, string | string[] | undefined>

/** Parameters the listing pages forward to the search API. Anything else in the URL is dropped. */
const FORWARD = new Set(["q", "category", "brand", "vendor", "price_min", "price_max", "rating", "in_stock", "sort", "page"])
const isForwarded = (key: string) => FORWARD.has(key) || /^attr\.[a-z][a-z0-9_]{0,39}$/.test(key)

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

/** Next.js `searchParams` to a clean URLSearchParams of listing parameters (empty values removed). */
export function listingParams(raw: RawParams): URLSearchParams {
  const out = new URLSearchParams()
  for (const key of Object.keys(raw).sort()) {
    if (!isForwarded(key)) continue
    const value = Array.isArray(raw[key]) ? (raw[key] as string[]).join(",") : first(raw[key])
    const clean = String(value ?? "").trim()
    if (clean) out.set(key, clean.slice(0, 200))
  }
  return out
}

export const values = (params: URLSearchParams, key: string): string[] =>
  (params.get(key) ?? "")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean)

/** href for `path` with `params`; "page" is dropped when it is 1. */
export function hrefWith(path: string, params: URLSearchParams): string {
  const p = new URLSearchParams(params)
  if (p.get("page") === "1") p.delete("page")
  const qs = p.toString()
  return qs ? `${path}?${qs}` : path
}

/** Sets (or with null, removes) parameters; any filter change returns to page 1. */
export function setParams(path: string, params: URLSearchParams, changes: Record<string, string | null>): string {
  const p = new URLSearchParams(params)
  for (const [k, v] of Object.entries(changes)) {
    if (v === null || v === "") p.delete(k)
    else p.set(k, v)
  }
  if (!("page" in changes)) p.delete("page")
  return hrefWith(path, p)
}

/** Adds or removes one value of a multi-value filter. */
export function toggleValue(path: string, params: URLSearchParams, key: string, value: string): string {
  const current = values(params, key)
  const next = current.includes(value) ? current.filter((v) => v !== value) : [...current, value]
  return setParams(path, params, { [key]: next.length ? next.join(",") : null })
}

export const pageHref = (path: string, params: URLSearchParams, page: number) =>
  setParams(path, params, { page: page > 1 ? String(page) : null })

/** Removes every filter but keeps the query text and sort. */
export function clearFilters(path: string, params: URLSearchParams): string {
  const p = new URLSearchParams()
  for (const k of ["q", "sort"]) if (params.get(k)) p.set(k, params.get(k)!)
  return hrefWith(path, p)
}

/** Number of active filters (not counting the query, sort, page or the page's own category). */
export function activeFilterCount(params: URLSearchParams): number {
  let n = 0
  for (const [k, v] of params) {
    if (["q", "sort", "page", "category"].includes(k)) continue
    if (k === "price_max" && params.get("price_min")) continue // a price band counts once
    n += k === "brand" || k === "vendor" || k.startsWith("attr.") ? values(params, k).length || (v ? 1 : 0) : 1
  }
  return n
}

// ---------- recently viewed (cookie nx_recent) ----------

/** Recent search terms live in this browser's localStorage (never sent to the server). */
export const RECENT_SEARCHES_KEY = "nx_recent_searches"
export const RECENT_SEARCHES_MAX = 6

/** List after searching `term`: newest first, case-insensitive duplicates dropped, blank or overlong terms ignored. */
export function pushRecentSearch(list: unknown, term: string): string[] {
  const clean = (s: unknown) => (typeof s === "string" ? s.trim().replace(/\s+/g, " ") : "")
  const prior = (Array.isArray(list) ? list : []).map(clean).filter((s) => s && s.length <= 80)
  const t = clean(term)
  const next = t && t.length <= 80 ? [t, ...prior.filter((s) => s.toLowerCase() !== t.toLowerCase())] : prior
  return next.slice(0, RECENT_SEARCHES_MAX)
}

/** Splits `text` around case-insensitive matches of the query's words, for highlighting suggestions. */
export function highlightParts(text: string, query: string): Array<{ text: string; match: boolean }> {
  const words = query.trim().split(/\s+/).filter((w) => w.length >= 2).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
  if (!words.length) return [{ text, match: false }]
  const split = new RegExp(`(${words.join("|")})`, "gi")
  const whole = new RegExp(`^(?:${words.join("|")})$`, "i")
  return text.split(split).filter(Boolean).map((part) => ({ text: part, match: whole.test(part) }))
}

export const RECENT_COOKIE = "nx_recent"
export const RECENT_MAX = 12
const HANDLE = /^[a-z0-9][a-z0-9-]{0,119}$/

/** Handles from the cookie value, most recent first; invalid entries and duplicates are dropped. */
export function parseRecent(value: string | undefined | null): string[] {
  if (!value) return []
  let decoded = value
  try {
    decoded = decodeURIComponent(value)
  } catch {
    return []
  }
  return [...new Set(decoded.split(",").filter((h) => HANDLE.test(h)))].slice(0, RECENT_MAX)
}

/** Cookie value after viewing `handle`: it moves to the front, the list stays at most RECENT_MAX long. */
export function pushRecent(value: string | undefined | null, handle: string): string {
  if (!HANDLE.test(handle)) return parseRecent(value).join(",")
  return [handle, ...parseRecent(value).filter((h) => h !== handle)].slice(0, RECENT_MAX).join(",")
}
