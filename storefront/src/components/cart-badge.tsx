"use client"

import { useEffect, useSyncExternalStore } from "react"
import { cartCountStore } from "@/lib/ui-store"

/**
 * Header cart count. The server passes the real count on every render of the layout
 * (`renderedAt` changes each time); in between, add-to-cart updates it optimistically.
 */
export function CartBadge({ count, renderedAt }: { count: number; renderedAt: number }) {
  useEffect(() => cartCountStore.set(count), [count, renderedAt])
  const value = useSyncExternalStore(cartCountStore.subscribe, cartCountStore.get, () => count)
  return (
    <span
      key={value}
      className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1 text-[11px] font-bold text-slate-900 ring-2 ring-white motion-safe:animate-[badge-bump_0.3s_ease-out]"
      data-testid="cart-count"
    >
      {value}
    </span>
  )
}
