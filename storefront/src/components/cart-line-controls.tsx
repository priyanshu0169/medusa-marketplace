"use client"

import { Heart, Loader2, Minus, Plus, Trash2 } from "lucide-react"
import { useRouter } from "next/navigation"
import { useOptimistic, useTransition } from "react"
import { updateLineAction } from "@/app/actions"
import { moveToWishlistAction } from "@/app/shop-actions"
import { cartCountStore, toast } from "@/lib/ui-store"

/** Stepper, remove and move-to-wishlist for one cart line; the page re-renders with new totals when done. */
export function CartLineControls({ lineId, quantity, title, productId }: { lineId: string; quantity: number; title: string; productId?: string | null }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [shown, setShown] = useOptimistic(quantity)

  function change(next: number) {
    startTransition(async () => {
      setShown(next)
      const result = await updateLineAction(lineId, next)
      if (!result.ok) {
        toast.error("Couldn't update your cart", result.error)
        return
      }
      cartCountStore.set(result.count)
      if (next === 0) toast.info("Removed from cart", title)
    })
  }

  function move() {
    if (!productId) return
    startTransition(async () => {
      const result = await moveToWishlistAction(lineId, productId)
      if (!result.ok) {
        toast.error("Couldn't move to your wishlist", result.error)
        return
      }
      if (typeof result.count === "number") cartCountStore.set(result.count)
      toast.success("Moved to wishlist", title, { href: "/wishlist", label: "View wishlist" })
      router.refresh()
    })
  }

  const step = "flex size-8 items-center justify-center text-slate-600 hover:bg-slate-100 disabled:opacity-40"
  const link = "inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-brand disabled:opacity-50"
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2" aria-busy={pending}>
      <div className="flex items-center overflow-hidden rounded-lg border border-slate-300 bg-white" role="group" aria-label={`Quantity of ${title}`}>
        <button type="button" className={step} aria-label="Decrease quantity" onClick={() => change(shown - 1)} disabled={pending || shown <= 1}>
          <Minus className="size-3.5" />
        </button>
        <span className="w-9 text-center text-sm font-medium" data-testid="line-quantity">{shown}</span>
        <button type="button" className={step} aria-label="Increase quantity" onClick={() => change(shown + 1)} disabled={pending}>
          <Plus className="size-3.5" />
        </button>
      </div>
      {productId && (
        <button type="button" className={link} onClick={move} disabled={pending} data-testid="move-to-wishlist">
          <Heart className="size-3.5" aria-hidden /> Move to wishlist
        </button>
      )}
      <button type="button" className={link} aria-label={`Remove ${title}`} onClick={() => change(0)} disabled={pending}>
        <Trash2 className="size-3.5" aria-hidden /> Remove
      </button>
      {pending && <Loader2 className="size-4 animate-spin text-slate-400" aria-label="Updating" />}
    </div>
  )
}
