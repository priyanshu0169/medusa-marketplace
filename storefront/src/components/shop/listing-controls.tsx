"use client"

import { RotateCw, SlidersHorizontal } from "lucide-react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { ReactNode, useState, useTransition } from "react"
import { Button } from "@/components/ui/button"
import { Sheet } from "@/components/ui/sheet"
import { cn } from "@/lib/cn"

export const SORT_OPTIONS = [
  { value: "relevance", label: "Relevance" },
  { value: "popular", label: "Popularity" },
  { value: "rating", label: "Customer rating" },
  { value: "newest", label: "Newest first" },
  { value: "price_asc", label: "Price: low to high" },
  { value: "price_desc", label: "Price: high to low" },
]

/** Sort menu: changes ?sort= and returns to page 1. */
export function SortSelect({ value }: { value: string }) {
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const [pending, start] = useTransition()
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="hidden text-slate-500 sm:inline">Sort by</span>
      <select
        value={value}
        disabled={pending}
        onChange={(e) => {
          const p = new URLSearchParams(params)
          if (e.target.value === "relevance") p.delete("sort")
          else p.set("sort", e.target.value)
          p.delete("page")
          start(() => router.push(p.size ? `${pathname}?${p}` : pathname))
        }}
        className="h-10 rounded-lg border border-slate-300 bg-white px-3 pr-8 text-sm shadow-sm focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand-200"
        aria-label="Sort products"
        data-testid="sort-select"
      >
        {SORT_OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </label>
  )
}

/** "Filters" button for phones and tablets; the server-rendered filter panel is shown in a sheet. */
export function MobileFilters({ count, children, resultCount }: { count: number; children: ReactNode; resultCount: number }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)} className="lg:hidden" data-testid="mobile-filters-button">
        <SlidersHorizontal aria-hidden /> Filters{count > 0 && <span className="rounded-full bg-brand px-1.5 text-xs text-white">{count}</span>}
      </Button>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title="Filters"
        footer={<Button className="w-full" onClick={() => setOpen(false)}>Show {resultCount} products</Button>}
      >
        {/* Filter links navigate without closing the sheet; the panel and the count above re-render with the results. */}
        {children}
      </Sheet>
    </>
  )
}

/** Error state for a failed listing: "Try again" re-renders the page on the server. */
export function ListingError({ className }: { className?: string }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  return (
    <div role="alert" className={cn("flex flex-col items-center gap-3 rounded-2xl border border-red-200 bg-red-50/50 px-6 py-14 text-center", className)} data-testid="error-state">
      <h2 className="text-lg font-semibold">We couldn&apos;t load the products</h2>
      <p className="max-w-md text-sm text-slate-600">Something went wrong on our side. Please try again in a moment.</p>
      <Button onClick={() => start(() => router.refresh())} disabled={pending}>
        <RotateCw className={cn(pending && "animate-spin")} aria-hidden /> Try again
      </Button>
    </div>
  )
}
