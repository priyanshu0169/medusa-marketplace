"use server"

import { revalidatePath, updateTag } from "next/cache"
import { CatalogError, storeFetch } from "@/lib/catalog"
import { getContext } from "@/lib/medusa"
import { updateLineAction } from "./actions"

/*
 * Shopper actions added in Phase 2: wishlist and reviews. Each returns a result instead of redirecting, so the
 * client component can show a toast and keep its place on the page.
 */

export type ActionResult = { ok: true } | { ok: false; error: string; signIn?: boolean }

const failure = (e: unknown): ActionResult => ({
  ok: false,
  error: e instanceof Error ? e.message : String(e),
  signIn: e instanceof CatalogError && e.status === 401,
})

/** Saves or removes a product; `saved` is the state the shopper asked for. */
export async function setWishlistAction(productId: string, saved: boolean): Promise<ActionResult> {
  const { token } = await getContext()
  if (!token) return { ok: false, error: "Sign in to save products", signIn: true }
  try {
    if (saved) {
      await storeFetch("/store/marketplace/wishlist", { method: "POST", auth: true, body: { product_id: productId } })
    } else {
      await storeFetch(`/store/marketplace/wishlist?product_id=${encodeURIComponent(productId)}`, { method: "DELETE", auth: true })
    }
    revalidatePath("/wishlist")
    return { ok: true }
  } catch (e) {
    return failure(e)
  }
}

export type ReviewInput = { rating: number; title?: string; body?: string }

/** Creates the shopper's review, or updates it when `update` is set. */
export async function saveReviewAction(handle: string, input: ReviewInput, update: boolean): Promise<ActionResult> {
  const { token } = await getContext()
  if (!token) return { ok: false, error: "Sign in to write a review", signIn: true }
  const rating = Math.round(Number(input.rating))
  if (!(rating >= 1 && rating <= 5)) return { ok: false, error: "Choose a rating from 1 to 5 stars" }
  const title = (input.title ?? "").trim()
  const body = (input.body ?? "").trim()
  if (title.length > 120) return { ok: false, error: "Keep the title under 120 characters" }
  if (body.length > 2000) return { ok: false, error: "Keep the review under 2,000 characters" }
  try {
    await storeFetch(`/store/marketplace/products/${encodeURIComponent(handle)}/reviews`, {
      method: update ? "PATCH" : "POST",
      auth: true,
      body: { rating, title: title || null, body: body || null },
    })
    updateTag(`reviews:${handle}`)
    revalidatePath(`/products/${handle}`)
    return { ok: true }
  } catch (e) {
    return failure(e)
  }
}

export async function deleteReviewAction(handle: string): Promise<ActionResult> {
  const { token } = await getContext()
  if (!token) return { ok: false, error: "Sign in first", signIn: true }
  try {
    await storeFetch(`/store/marketplace/products/${encodeURIComponent(handle)}/reviews`, { method: "DELETE", auth: true })
    updateTag(`reviews:${handle}`)
    revalidatePath(`/products/${handle}`)
    return { ok: true }
  } catch (e) {
    return failure(e)
  }
}

/** Cart line to wishlist: saves the product, then removes the line. Returns the new cart item count. */
export async function moveToWishlistAction(lineId: string, productId: string): Promise<ActionResult & { count?: number }> {
  const saved = await setWishlistAction(productId, true)
  if (!saved.ok) return saved
  const removed = await updateLineAction(lineId, 0)
  if (!removed.ok) return { ok: false, error: removed.error }
  return { ok: true, count: removed.count }
}
