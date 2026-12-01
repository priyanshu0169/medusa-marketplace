"use client"

import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { useEffect } from "react"
import { toast } from "@/lib/ui-store"

const NOTICES: Record<string, [title: string, body?: string]> = {
  "signed-in": ["Signed in", "Welcome back."],
  "signed-out": ["Signed out", "See you soon."],
  welcome: ["Your account is ready", "Happy shopping!"],
  "business-applied": ["Application received", "We'll verify your GSTIN shortly."],
  "channel-business": ["Showing the business catalog"],
  "channel-consumer": ["Showing the consumer catalog"],
}

/** Turns ?notice=<key> (set by server actions before redirecting) into a toast, then cleans the URL. */
export function UrlToasts() {
  const params = useSearchParams()
  const pathname = usePathname()
  const router = useRouter()
  const notice = params.get("notice")

  useEffect(() => {
    if (!notice) return
    const n = NOTICES[notice]
    if (n) toast.success(n[0], n[1])
    const rest = new URLSearchParams(params)
    rest.delete("notice")
    router.replace(rest.size ? `${pathname}?${rest}` : pathname, { scroll: false })
  }, [notice, params, pathname, router])

  return null
}
