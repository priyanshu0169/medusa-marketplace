"use client"

import { useEffect } from "react"
import { pushRecent, RECENT_COOKIE } from "@/lib/search-url"

/** Adds the product to the recently viewed cookie (per browser, 30 days). */
export function RecordView({ handle }: { handle: string }) {
  useEffect(() => {
    const current = document.cookie.split("; ").find((c) => c.startsWith(`${RECENT_COOKIE}=`))?.slice(RECENT_COOKIE.length + 1)
    const next = pushRecent(current, handle)
    document.cookie = `${RECENT_COOKIE}=${encodeURIComponent(next)}; path=/; max-age=${60 * 60 * 24 * 30}; samesite=lax`
  }, [handle])
  return null
}
