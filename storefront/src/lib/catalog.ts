import { BACKEND_URL, getContext } from "./medusa"

/*
 * Catalog client for the shop pages (design §4). Every request carries the active channel's publishable key, so a
 * Business-only product never reaches Consumer pages. Public reads are cached for 60 seconds with tags (the key is
 * part of Next's fetch cache key, so channels never share entries); customer data is never cached.
 */

export const CATALOG_REVALIDATE = 60

export type ProductCard = {
  id: string
  handle: string
  title: string
  thumbnail: string | null
  brand: { name: string; slug: string } | null
  vendor: { name: string; code: string } | null
  category: { name: string; handle: string } | null
  price: { min: number; max: number; currency_code: string }
  in_stock: boolean
  available: number
  variant_count: number
  default_variant_id: string | null
  rating: number
  review_count: number
}

export type FacetValue = { value: string; label: string; count: number }
export type SearchResult = {
  products: ProductCard[]
  count: number
  page: number
  pages: number
  limit: number
  query: { q: string | null; corrected_query: string | null; mode: "and" | "or" | null }
  facets: {
    categories: FacetValue[]
    brands: FacetValue[]
    vendors: FacetValue[]
    price: Array<{ value: string; label: string; min: number | null; max: number | null; count: number }>
    rating: Array<{ value: number; label: string; count: number }>
    availability: { in_stock: number; total: number }
    attributes: Array<{ key: string; label: string; type: string; unit: string | null; values: Array<{ value: string; count: number }> }>
  }
}

export type Suggestions = {
  terms: string[]
  products: ProductCard[]
  categories: Array<{ handle: string; name: string; count: number }>
}

export type HomeSections = {
  featured_categories: Array<{ handle: string; name: string; count: number; image: string | null }>
  best_sellers: ProductCard[]
  new_arrivals: ProductCard[]
  top_rated: ProductCard[]
  featured_vendors: Array<{ code: string; name: string; product_count: number; rating: number | null; review_count: number }>
}

export type CategoryNode = { id: string; name: string; handle: string; product_count: number; children: CategoryNode[] }

export type VendorProfile = {
  code: string
  name: string
  description: string | null
  city: string | null
  state: string | null
  member_since: string
  rating: number | null
  review_count: number
  product_count: number
  top_categories: Array<{ name: string; handle: string; count: number }>
}

export type ProductExtras = {
  brand: { name: string; slug: string } | null
  vendor: { name: string; code: string } | null
  category_path: Array<{ name: string; handle: string }>
  specifications: Array<{ key: string; label: string; value: string | number | boolean | null; unit: string | null }>
}

export type Review = {
  id: string
  rating: number
  title: string | null
  body: string | null
  author_name: string
  verified_purchase: boolean
  /** Seeded demonstration review (shown with a "Demo review" tag). */
  demo?: boolean
  created_at: string
  updated_at: string
}
export type ReviewSort = "newest" | "highest" | "lowest"
export type ReviewPage = {
  summary: { count: number; average: number | null; distribution: Record<"1" | "2" | "3" | "4" | "5", number>; demo_count?: number }
  reviews: Review[]
  page: number
  pages: number
  mine: (Review & { status: "published" | "hidden" }) | null
}

export type WishlistItem =
  | { product_id: string; saved_at: string; available: true; product: ProductCard }
  | { product_id: string; saved_at: string; available: false; product: { id: string; handle: string | null; title: string } }

export class CatalogError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}

type Options = { revalidate?: number; tags?: string[]; auth?: boolean; method?: string; body?: unknown }

/** Store API call with the channel's key. `auth` adds the shopper's token and disables caching. */
export async function storeFetch<T>(path: string, opts: Options = {}): Promise<T> {
  const { channel, token } = await getContext()
  const headers: Record<string, string> = { "x-publishable-api-key": channel.publishable_key }
  if (opts.body !== undefined) headers["content-type"] = "application/json"
  const authed = opts.auth && token
  if (authed) headers.authorization = `Bearer ${token}`
  const cacheable = !authed && (opts.method ?? "GET") === "GET" && opts.revalidate !== undefined
  const res = await fetch(`${BACKEND_URL}${path}`, {
    method: opts.method ?? "GET",
    headers,
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    ...(cacheable ? { next: { revalidate: opts.revalidate, tags: opts.tags } } : { cache: "no-store" as const }),
  })
  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    throw new CatalogError(data?.message ?? `Request failed (${res.status})`, res.status)
  }
  return res.json() as Promise<T>
}

const cached = (tags: string[]) => ({ revalidate: CATALOG_REVALIDATE, tags })

/** Product search; `params` uses the API's parameter names (lib/search-url.ts). */
export function searchProducts(params: URLSearchParams) {
  const qs = params.toString()
  return storeFetch<SearchResult>(`/store/marketplace/search${qs ? `?${qs}` : ""}`, cached(["catalog", "search"]))
}

export function getSuggestions(q: string) {
  return storeFetch<Suggestions>(`/store/marketplace/search/suggestions?q=${encodeURIComponent(q)}`, cached(["catalog", "suggest"]))
}

export function getHome() {
  return storeFetch<HomeSections>("/store/marketplace/home", cached(["catalog", "home"]))
}

export async function getCategories(): Promise<CategoryNode[]> {
  const { categories } = await storeFetch<{ categories: CategoryNode[] }>("/store/marketplace/categories", {
    revalidate: 300,
    tags: ["catalog", "categories"],
  })
  // Only categories with products in this channel are shown.
  const prune = (list: CategoryNode[]): CategoryNode[] =>
    list.filter((c) => c.product_count > 0).map((c) => ({ ...c, children: prune(c.children) }))
  return prune(categories)
}

/** The category and its ancestors (root first), or null when it isn't in the channel's tree. */
export function findCategory(tree: CategoryNode[], handle: string): { node: CategoryNode; path: CategoryNode[] } | null {
  for (const node of tree) {
    if (node.handle === handle) return { node, path: [node] }
    const found = findCategory(node.children, handle)
    if (found) return { node: found.node, path: [node, ...found.path] }
  }
  return null
}

/** Public vendor profile, or null for an unknown or inactive vendor. */
export async function getVendor(code: string): Promise<VendorProfile | null> {
  try {
    const { vendor } = await storeFetch<{ vendor: VendorProfile }>(`/store/marketplace/vendors/${encodeURIComponent(code)}`, cached(["catalog", `vendor:${code}`]))
    return vendor
  } catch (e) {
    if (e instanceof CatalogError && e.status === 404) return null
    throw e
  }
}

/** Brand, vendor, category path and specifications; null when the product isn't visible in the channel. */
export async function getProductExtras(handle: string): Promise<ProductExtras | null> {
  try {
    return await storeFetch<ProductExtras>(`/store/marketplace/products/${encodeURIComponent(handle)}/extras`, cached(["catalog", `product:${handle}`]))
  } catch (e) {
    if (e instanceof CatalogError && e.status === 404) return null
    throw e
  }
}

/** Published reviews; for a signed-in shopper also their own review (not cached). */
export async function getReviews(handle: string, sort: ReviewSort = "newest", page = 1): Promise<ReviewPage> {
  const { token } = await getContext()
  const path = `/store/marketplace/products/${encodeURIComponent(handle)}/reviews?sort=${sort}&page=${page}`
  return storeFetch<ReviewPage>(path, token ? { auth: true } : cached(["reviews", `reviews:${handle}`]))
}

/** The shopper's wishlist; empty when signed out. */
export async function getWishlist(): Promise<WishlistItem[]> {
  const { token } = await getContext()
  if (!token) return []
  const { items } = await storeFetch<{ items: WishlistItem[] }>("/store/marketplace/wishlist", { auth: true })
  return items
}

/** Product ids on the wishlist, for the hearts on cards. Never fails the page. */
export async function getWishlistIds(): Promise<Set<string>> {
  try {
    return new Set((await getWishlist()).map((i) => i.product_id))
  } catch {
    return new Set()
  }
}
