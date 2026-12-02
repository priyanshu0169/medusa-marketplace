import { cva, type VariantProps } from "class-variance-authority"
import { imageSources } from "@/lib/media"
import { ChevronLeft, ChevronRight, Star } from "lucide-react"
import Link from "next/link"
import { ComponentProps, ReactNode } from "react"
import { cn } from "@/lib/cn"
import { money } from "@/lib/money"

/* Server-safe building blocks of the NexaMart design system (D5). Client-only primitives live in sheet.tsx. */

export const badgeVariants = cva("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium", {
  variants: {
    tone: {
      neutral: "bg-slate-100 text-slate-700",
      brand: "bg-brand-50 text-brand-800",
      accent: "bg-accent-100 text-accent-700",
      success: "bg-emerald-50 text-emerald-700",
      warning: "bg-amber-50 text-amber-800",
      danger: "bg-red-50 text-red-700",
    },
  },
  defaultVariants: { tone: "neutral" },
})

export function Badge({ className, tone, ...props }: ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />
}

export function Card({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("rounded-2xl border border-slate-200 bg-white shadow-card", className)} {...props} />
}

export function Skeleton({ className, ...props }: ComponentProps<"div">) {
  return <div aria-hidden className={cn("skeleton", className)} {...props} />
}

/** Read-only star rating; `value` from 0 to 5 in steps of 0.1. */
export function RatingStars({ value, size = 14, className }: { value: number; size?: number; className?: string }) {
  const pct = Math.max(0, Math.min(100, (value / 5) * 100))
  return (
    <span className={cn("relative inline-flex", className)} role="img" aria-label={`Rated ${value.toFixed(1)} out of 5`}>
      <span className="flex text-slate-300">
        {Array.from({ length: 5 }, (_, i) => <Star key={i} width={size} height={size} fill="currentColor" strokeWidth={0} />)}
      </span>
      <span className="absolute inset-y-0 left-0 flex overflow-hidden text-amber-500" style={{ width: `${pct}%` }}>
        {Array.from({ length: 5 }, (_, i) => <Star key={i} width={size} height={size} fill="currentColor" strokeWidth={0} className="shrink-0" />)}
      </span>
    </span>
  )
}

/** Rating with its review count, or nothing when there are no reviews. */
export function RatingSummary({ rating, count, className }: { rating: number; count: number; className?: string }) {
  if (!count) return null
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-xs text-slate-600", className)}>
      <RatingStars value={rating} />
      <span className="font-medium text-slate-800">{rating.toFixed(1)}</span>
      <span>({count})</span>
    </span>
  )
}

/** A price, or "From" the lowest price when variants differ. */
export function Price({ min, max, currency, className, size = "md" }: { min: number; max?: number; currency: string; className?: string; size?: "sm" | "md" | "lg" }) {
  const from = max !== undefined && max > min
  return (
    <span className={cn("font-semibold tracking-tight text-slate-900", size === "lg" ? "text-2xl" : size === "sm" ? "text-sm" : "text-base", className)}>
      {from && <span className="mr-1 text-xs font-normal text-slate-500">From</span>}
      {money(min, currency)}
    </span>
  )
}

export function Breadcrumbs({ items }: { items: Array<{ label: string; href?: string }> }) {
  return (
    <nav aria-label="Breadcrumb" className="text-sm text-slate-500">
      <ol className="flex flex-wrap items-center gap-1">
        {items.map((item, i) => (
          <li key={i} className="flex items-center gap-1">
            {i > 0 && <ChevronRight className="size-3.5 text-slate-400" aria-hidden />}
            {item.href ? (
              <Link href={item.href} className="hover:text-brand hover:underline">{item.label}</Link>
            ) : (
              <span aria-current="page" className="font-medium text-slate-800">{item.label}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  )
}

/** Page links that keep the other query parameters. */
export function Pagination({ page, pages, href }: { page: number; pages: number; href: (page: number) => string }) {
  if (pages <= 1) return null
  const nums = new Set([1, pages, page - 1, page, page + 1].filter((n) => n >= 1 && n <= pages))
  const list = [...nums].sort((a, b) => a - b)
  const cell = "inline-flex h-10 min-w-10 items-center justify-center rounded-lg border px-3 text-sm"
  return (
    <nav aria-label="Pagination" className="flex flex-wrap items-center justify-center gap-1.5" data-testid="pagination">
      {page > 1 ? (
        <Link href={href(page - 1)} className={cn(cell, "border-slate-300 bg-white hover:bg-slate-50")} aria-label="Previous page"><ChevronLeft className="size-4" /></Link>
      ) : (
        <span className={cn(cell, "border-slate-200 text-slate-300")} aria-hidden><ChevronLeft className="size-4" /></span>
      )}
      {list.map((n, i) => (
        <span key={n} className="flex items-center gap-1.5">
          {i > 0 && n - list[i - 1] > 1 && <span className="px-1 text-slate-400">…</span>}
          {n === page ? (
            <span aria-current="page" className={cn(cell, "border-brand bg-brand font-semibold text-white")}>{n}</span>
          ) : (
            <Link href={href(n)} className={cn(cell, "border-slate-300 bg-white hover:bg-slate-50")}>{n}</Link>
          )}
        </span>
      ))}
      {page < pages ? (
        <Link href={href(page + 1)} className={cn(cell, "border-slate-300 bg-white hover:bg-slate-50")} aria-label="Next page"><ChevronRight className="size-4" /></Link>
      ) : (
        <span className={cn(cell, "border-slate-200 text-slate-300")} aria-hidden><ChevronRight className="size-4" /></span>
      )}
    </nav>
  )
}

export function EmptyState({ icon, title, children, action, className }: { icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center gap-3 rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center", className)} data-testid="empty-state">
      {icon && <span className="flex size-12 items-center justify-center rounded-full bg-brand-50 text-brand [&_svg]:size-6">{icon}</span>}
      <h2 className="text-lg font-semibold">{title}</h2>
      {children && <div className="max-w-md text-sm text-slate-600">{children}</div>}
      {action}
    </div>
  )
}

export function SectionHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-end justify-between gap-4">
      <div>
        <h2 className="text-xl font-semibold sm:text-2xl">{title}</h2>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {action}
    </div>
  )
}

/**
 * Product image: generated SVGs (and other images) as sized <img>; the first image of a page loads eagerly with high
 * priority, the rest lazily. Raster vendor photos can move to next/image once remote patterns exist (Phase 4).
 */
export function ProductImage({ src, alt, priority = false, className, sizes }: { src: string | null; alt: string; priority?: boolean; className?: string; sizes?: string }) {
  if (!src) {
    const initials = alt.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("")
    return (
      <div className={cn("flex aspect-square items-center justify-center bg-gradient-to-br from-brand-100 to-brand-200 text-3xl font-bold text-brand-800", className)} aria-label={alt} role="img">
        {initials}
      </div>
    )
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      {...imageSources(src, "large")}
      alt={alt}
      width={1000}
      height={1000}
      sizes={sizes ?? "(min-width: 1024px) 20vw, (min-width: 640px) 33vw, 50vw"}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : "auto"}
      decoding="async"
      className={cn("aspect-square h-auto w-full object-cover", className)}
    />
  )
}

export const inputClass =
  "h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm shadow-sm placeholder:text-slate-400 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand-200 aria-[invalid=true]:border-red-500"

export function Field({ label, error, hint, children, className }: { label: string; error?: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn("flex flex-col gap-1.5 text-sm", className)}>
      <span className="font-medium text-slate-700">{label}</span>
      {children}
      {error ? <span className="text-xs text-red-600" role="alert">{error}</span> : hint ? <span className="text-xs text-slate-500">{hint}</span> : null}
    </label>
  )
}
