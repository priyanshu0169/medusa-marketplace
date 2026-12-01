"use client"

import { CircleAlert, RotateCw } from "lucide-react"
import { usePathname } from "next/navigation"
import { useEffect } from "react"
import { Button, ButtonLink } from "@/components/ui/button"

/**
 * Page-level failures (catalog, cart, orders). Renders inside the shop header and footer. Shows fixed copy only: in
 * production Server Component errors arrive with a generic message, and the digest is the only detail safe to show.
 */
export default function ShopError({ error, retry }: { error: unknown; retry: () => void }) {
  const pathname = usePathname()
  const onCatalog = pathname === "/" || pathname.startsWith("/search") || pathname.startsWith("/c/")
  useEffect(() => console.error(error), [error])
  const digest = error instanceof Error && "digest" in error ? String(error.digest) : null
  return (
    <div role="alert" className="flex flex-col items-center gap-3 rounded-2xl border border-red-200 bg-white px-6 py-16 text-center" data-testid="error-state">
      <span className="flex size-12 items-center justify-center rounded-full bg-red-50 text-red-600"><CircleAlert className="size-6" aria-hidden /></span>
      <h1 className="text-xl font-semibold">{onCatalog ? "We couldn't load the products" : "We couldn't load this page"}</h1>
      <p className="max-w-md text-sm text-slate-600">Something went wrong on our side. Please try again in a moment.</p>
      <div className="mt-2 flex gap-2">
        <Button onClick={() => retry()}><RotateCw aria-hidden /> Try again</Button>
        {pathname !== "/" && <ButtonLink href="/" variant="secondary">Back to the homepage</ButtonLink>}
      </div>
      {digest && <p className="text-xs text-slate-400">Reference: <code>{digest}</code></p>}
    </div>
  )
}
