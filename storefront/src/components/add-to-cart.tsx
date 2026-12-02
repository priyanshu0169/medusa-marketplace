"use client"

import { Loader2, Minus, Plus, ShoppingCart, Zap } from "lucide-react"
import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"
import { addToCartAction } from "@/app/actions"
import { cn } from "@/lib/cn"
import { bumpCartCount, cartCountStore, toast } from "@/lib/ui-store"
import { buttonVariants } from "./ui/button"

/**
 * Quantity stepper + add button. The header badge moves immediately (optimistic);
 * the server's count replaces it when the request finishes, or it's rolled back on error.
 * `maxQuantity` clamps the stepper; `disabled` shows `disabledLabel` instead (e.g. out of stock).
 * `compact` (product cards) adds one item without a stepper.
 */
export function AddToCart({
  variantId,
  title,
  signedIn,
  returnTo,
  maxQuantity,
  disabled = false,
  disabledLabel = "Unavailable",
  compact = false,
  size = "md",
  buyNow = false,
}: {
  variantId: string
  title: string
  signedIn: boolean
  returnTo: string
  maxQuantity?: number
  disabled?: boolean
  disabledLabel?: string
  compact?: boolean
  size?: "md" | "lg"
  /** Also offer "Buy now": add the chosen quantity, then go straight to checkout on the cart page. */
  buyNow?: boolean
}) {
  const router = useRouter()
  const max = Math.max(1, maxQuantity ?? Number.POSITIVE_INFINITY)
  const clamp = (n: number) => Math.min(max, Math.max(1, Math.floor(n) || 1))
  const [qty, setQty] = useState(1)
  const [pending, startTransition] = useTransition()
  const locked = pending || disabled

  function add(checkout = false) {
    if (!signedIn) {
      router.push(`/login?returnTo=${encodeURIComponent(returnTo)}&reason=cart`)
      return
    }
    const quantity = qty
    bumpCartCount(quantity)
    startTransition(async () => {
      // Only the variant and quantity go to the server; Medusa prices the line.
      const result = await addToCartAction(variantId, quantity)
      if (result.ok) {
        cartCountStore.set(result.count)
        if (checkout) return router.push("/cart#checkout")
        toast.success("Added to cart", `${title} × ${quantity}`, { href: "/cart", label: "View cart" })
        setQty(1)
      } else {
        bumpCartCount(-quantity)
        if (result.signIn) router.push(`/login?returnTo=${encodeURIComponent(returnTo)}&reason=cart`)
        else toast.error("Couldn't add to cart", result.error)
      }
    })
  }

  const step = "flex w-10 items-center justify-center text-slate-600 hover:bg-slate-100 disabled:opacity-40"
  const row = (
    <div className="flex items-stretch gap-2">
      {!compact && (
        <div className={cn("flex overflow-hidden rounded-lg border border-slate-300 bg-white", size === "lg" ? "h-12" : "h-10")} role="group" aria-label={`Quantity of ${title}`}>
          <button type="button" className={step} aria-label="Decrease quantity" onClick={() => setQty((q) => clamp(q - 1))} disabled={qty <= 1 || locked}>
            <Minus className="size-4" />
          </button>
          <input
            type="number"
            name="quantity"
            min={1}
            max={Number.isFinite(max) ? max : undefined}
            value={qty}
            aria-label="Quantity"
            onChange={(e) => setQty(clamp(Number(e.target.value)))}
            disabled={locked}
            className="w-12 border-x border-slate-200 text-center text-sm font-medium [appearance:textfield] focus:outline-none [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
          />
          <button type="button" className={step} aria-label="Increase quantity" onClick={() => setQty((q) => clamp(q + 1))} disabled={qty >= max || locked}>
            <Plus className="size-4" />
          </button>
        </div>
      )}
      <button
        type="button"
        className={cn(buttonVariants({ variant: disabled ? "secondary" : "primary", size: compact ? "sm" : size }), "flex-1")}
        onClick={() => add()}
        disabled={locked}
        aria-busy={pending}
      >
        {pending ? (
          <><Loader2 className="animate-spin" aria-hidden />Adding…</>
        ) : disabled ? (
          disabledLabel
        ) : (
          <><ShoppingCart aria-hidden />Add to cart</>
        )}
      </button>
    </div>
  )
  if (!buyNow || compact || disabled) return row
  return (
    <div className="space-y-2">
      {row}
      <button
        type="button"
        className={cn(buttonVariants({ variant: "accent", size }), "w-full")}
        onClick={() => add(true)}
        disabled={locked}
        data-testid="buy-now"
      >
        <Zap aria-hidden />Buy now
      </button>
    </div>
  )
}
