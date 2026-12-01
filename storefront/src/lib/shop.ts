import { cookies } from "next/headers"
import { getWishlistIds, ProductCard, searchProducts } from "./catalog"
import { getContext } from "./medusa"
import { parseRecent, RECENT_COOKIE } from "./search-url"

/** What product cards need about the shopper: signed in, saved products, and where to return after sign-in. */
export async function cardContext(returnTo: string) {
  const { token } = await getContext()
  return { signedIn: !!token, wishlist: token ? await getWishlistIds() : new Set<string>(), returnTo }
}

/** Recently viewed products from the nx_recent cookie, in viewing order, optionally without one handle. */
export async function recentlyViewed(exclude?: string): Promise<ProductCard[]> {
  const handles = parseRecent((await cookies()).get(RECENT_COOKIE)?.value).filter((h) => h !== exclude)
  if (!handles.length) return []
  try {
    const params = new URLSearchParams({ handles: handles.join(","), limit: String(handles.length) })
    return (await searchProducts(params)).products
  } catch {
    return []
  }
}
