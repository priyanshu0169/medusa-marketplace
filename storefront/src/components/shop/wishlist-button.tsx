"use client"

import { Heart } from "lucide-react"
import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"
import { setWishlistAction } from "@/app/shop-actions"
import { cn } from "@/lib/cn"
import { toast } from "@/lib/ui-store"

/**
 * Heart toggle on cards and the product page. Updates instantly and rolls back on failure; signed-out shoppers are
 * sent to sign in and come back to `returnTo`.
 */
export function WishlistButton({
  productId,
  title,
  saved: initial,
  signedIn,
  returnTo,
  variant = "overlay",
}: {
  productId: string
  title: string
  saved: boolean
  signedIn: boolean
  returnTo: string
  variant?: "overlay" | "button"
}) {
  const router = useRouter()
  const [saved, setSaved] = useState(initial)
  const [pending, start] = useTransition()

  function toggle() {
    if (!signedIn) {
      router.push(`/login?returnTo=${encodeURIComponent(returnTo)}&reason=wishlist`)
      return
    }
    const next = !saved
    setSaved(next)
    start(async () => {
      const result = await setWishlistAction(productId, next)
      if (result.ok) {
        if (next) toast.success("Saved to wishlist", title, { href: "/wishlist", label: "View wishlist" })
        else toast.info("Removed from wishlist", title)
      } else {
        setSaved(!next)
        if (result.signIn) router.push(`/login?returnTo=${encodeURIComponent(returnTo)}&reason=wishlist`)
        else toast.error("Couldn't update your wishlist", result.error)
      }
    })
  }

  const label = saved ? `Remove ${title} from wishlist` : `Save ${title} to wishlist`
  if (variant === "button") {
    return (
      <button
        type="button"
        onClick={toggle}
        disabled={pending}
        aria-pressed={saved}
        aria-label={label}
        className="inline-flex h-12 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-60"
        data-testid="wishlist-toggle"
      >
        <Heart className={cn("size-5", saved && "fill-red-500 text-red-500")} aria-hidden />
        {saved ? "Saved" : "Save"}
      </button>
    )
  }
  return (
    <button
      type="button"
      onClick={toggle}
      disabled={pending}
      aria-pressed={saved}
      aria-label={label}
      className="flex size-9 items-center justify-center rounded-full bg-white/95 text-slate-600 shadow-card transition hover:scale-105 hover:text-red-500 disabled:opacity-70"
      data-testid="wishlist-toggle"
    >
      <Heart className={cn("size-[18px]", saved && "fill-red-500 text-red-500")} aria-hidden />
    </button>
  )
}
