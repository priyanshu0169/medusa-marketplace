import { Check, SearchX, X } from "lucide-react"
import Link from "next/link"
import { ReactNode } from "react"
import { ButtonLink } from "@/components/ui/button"
import { EmptyState, Pagination, RatingStars } from "@/components/ui/primitives"
import { SearchResult } from "@/lib/catalog"
import { cn } from "@/lib/cn"
import { activeFilterCount, clearFilters, pageHref, setParams, toggleValue, values } from "@/lib/search-url"
import { CardContext, ProductGrid } from "./product-card"
import { ListingError, MobileFilters, SortSelect } from "./listing-controls"

/*
 * The listing used by /search, /c/[handle] and /vendors/[code]: filters on the left (in a sheet below 1024 px),
 * result count, sort, active filter chips, the grid and pagination. Every control is a link or updates the URL.
 */

type Props = {
  path: string
  /** URL parameters (what the shopper sees); `fixed` are added for the API only (e.g. the page's category). */
  params: URLSearchParams
  result: SearchResult | null
  ctx: CardContext
  /** Facets the page doesn't show (the vendor page hides the vendor facet). */
  hide?: Array<"category" | "vendor">
  categoryLabel?: string
  header?: ReactNode
}

function FacetLink({ href, active, children, count, kind = "check" }: { href: string; active: boolean; children: ReactNode; count?: number; kind?: "check" | "radio" }) {
  return (
    <Link href={href} scroll={false} className="group flex items-center gap-2.5 rounded-md py-1.5 text-sm text-slate-700 hover:text-brand" aria-current={active ? "true" : undefined} rel="nofollow">
      <span
        className={cn(
          "flex size-4 shrink-0 items-center justify-center border transition",
          kind === "radio" ? "rounded-full" : "rounded",
          active ? "border-brand bg-brand text-white" : "border-slate-300 bg-white group-hover:border-brand"
        )}
        aria-hidden
      >
        {active && (kind === "radio" ? <span className="size-1.5 rounded-full bg-white" /> : <Check className="size-3" strokeWidth={3} />)}
      </span>
      <span className={cn("min-w-0 flex-1 truncate", active && "font-medium text-slate-900")}>{children}</span>
      {count !== undefined && <span className="text-xs text-slate-400">{count}</span>}
    </Link>
  )
}

function FacetGroup({ title, children, open = true }: { title: string; children: ReactNode; open?: boolean }) {
  return (
    <details open={open} className="group border-b border-slate-200 py-3 last:border-0">
      <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-semibold text-slate-900 [&::-webkit-details-marker]:hidden">
        {title}
        <span className="text-slate-400 transition group-open:rotate-45" aria-hidden>+</span>
      </summary>
      <div className="mt-2">{children}</div>
    </details>
  )
}

function Filters({ path, params, result, hide = [] }: Pick<Props, "path" | "params" | "result" | "hide">) {
  if (!result) return null
  const f = result.facets
  const priceKey = `${params.get("price_min") ?? ""}-${params.get("price_max") ?? ""}`
  return (
    <div data-testid="filters">
      {!hide.includes("category") && f.categories.length > 0 && (
        <FacetGroup title="Category">
          <ul>
            {f.categories.map((c) => (
              <li key={c.value}>
                <Link href={setParams(`/c/${c.value}`, params, { category: null })} className="flex items-center justify-between py-1.5 text-sm text-slate-700 hover:text-brand">
                  <span className="truncate">{c.label}</span> <span className="text-xs text-slate-400">{c.count}</span>
                </Link>
              </li>
            ))}
          </ul>
        </FacetGroup>
      )}
      <FacetGroup title="Price">
        {f.price.filter((b) => b.count > 0 || priceKey === `${b.min ?? ""}-${b.max ?? ""}`).map((b) => {
          const key = `${b.min ?? ""}-${b.max ?? ""}`
          const active = priceKey === key
          return (
            <FacetLink
              key={b.value}
              kind="radio"
              active={active}
              count={b.count}
              href={setParams(path, params, active ? { price_min: null, price_max: null } : { price_min: b.min === null ? null : String(b.min), price_max: b.max === null ? null : String(b.max) })}
            >
              {b.label}
            </FacetLink>
          )
        })}
      </FacetGroup>
      {f.brands.length > 0 && (
        <FacetGroup title="Brand">
          <div className="max-h-64 overflow-y-auto pr-1">
            {f.brands.map((b) => (
              <FacetLink key={b.value} active={values(params, "brand").includes(b.value)} count={b.count} href={toggleValue(path, params, "brand", b.value)}>
                {b.label}
              </FacetLink>
            ))}
          </div>
        </FacetGroup>
      )}
      <FacetGroup title="Customer rating">
        {f.rating.map((r) => {
          const active = params.get("rating") === String(r.value)
          return (
            <FacetLink key={r.value} kind="radio" active={active} count={r.count} href={setParams(path, params, { rating: active ? null : String(r.value) })}>
              <span className="inline-flex items-center gap-1.5"><RatingStars value={r.value} size={12} /> &amp; up</span>
            </FacetLink>
          )
        })}
      </FacetGroup>
      <FacetGroup title="Availability">
        <FacetLink active={params.get("in_stock") === "true"} count={f.availability.in_stock} href={setParams(path, params, { in_stock: params.get("in_stock") === "true" ? null : "true" })}>
          In stock only
        </FacetLink>
      </FacetGroup>
      {!hide.includes("vendor") && f.vendors.length > 0 && (
        <FacetGroup title="Seller">
          <div className="max-h-64 overflow-y-auto pr-1">
            {f.vendors.map((v) => (
              <FacetLink key={v.value} active={values(params, "vendor").includes(v.value)} count={v.count} href={toggleValue(path, params, "vendor", v.value)}>
                {v.label}
              </FacetLink>
            ))}
          </div>
        </FacetGroup>
      )}
      {f.attributes.filter((a) => a.values.length > 0).map((a) => (
        <FacetGroup key={a.key} title={a.unit ? `${a.label} (${a.unit})` : a.label} open={false}>
          <div className="max-h-64 overflow-y-auto pr-1">
            {a.values.map((v) => (
              <FacetLink key={v.value} active={values(params, `attr.${a.key}`).includes(v.value)} count={v.count} href={toggleValue(path, params, `attr.${a.key}`, v.value)}>
                {a.type === "boolean" ? (v.value === "true" ? "Yes" : "No") : v.value}
              </FacetLink>
            ))}
          </div>
        </FacetGroup>
      ))}
    </div>
  )
}

/** Chips for the active filters, each removing itself, plus "Clear all". */
function ActiveFilters({ path, params, result }: { path: string; params: URLSearchParams; result: SearchResult }) {
  const label = (list: Array<{ value: string; label: string }>, v: string) => list.find((x) => x.value === v)?.label ?? v
  const chips: Array<{ label: string; href: string }> = []
  for (const b of values(params, "brand")) chips.push({ label: label(result.facets.brands, b), href: toggleValue(path, params, "brand", b) })
  for (const v of values(params, "vendor")) chips.push({ label: label(result.facets.vendors, v), href: toggleValue(path, params, "vendor", v) })
  if (params.get("price_min") || params.get("price_max")) {
    const band = result.facets.price.find((b) => String(b.min ?? "") === (params.get("price_min") ?? "") && String(b.max ?? "") === (params.get("price_max") ?? ""))
    chips.push({ label: band?.label ?? "Price", href: setParams(path, params, { price_min: null, price_max: null }) })
  }
  if (params.get("rating")) chips.push({ label: `${params.get("rating")}★ & up`, href: setParams(path, params, { rating: null }) })
  if (params.get("in_stock") === "true") chips.push({ label: "In stock", href: setParams(path, params, { in_stock: null }) })
  for (const [k] of params) {
    if (!k.startsWith("attr.")) continue
    const def = result.facets.attributes.find((a) => `attr.${a.key}` === k)
    for (const v of values(params, k)) chips.push({ label: `${def?.label ?? k.slice(5)}: ${v}`, href: toggleValue(path, params, k, v) })
  }
  if (!chips.length) return null
  return (
    <div className="flex flex-wrap items-center gap-2" data-testid="active-filters">
      {chips.map((c) => (
        <Link key={c.href + c.label} href={c.href} scroll={false} className="inline-flex items-center gap-1 rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-xs font-medium text-brand-800 hover:bg-brand-100" aria-label={`Remove filter ${c.label}`}>
          {c.label} <X className="size-3.5" aria-hidden />
        </Link>
      ))}
      <Link href={clearFilters(path, params)} className="text-xs font-medium text-slate-600 underline-offset-2 hover:text-brand hover:underline">Clear all</Link>
    </div>
  )
}

export function Listing({ path, params, result, ctx, hide, header }: Props) {
  const filterCount = activeFilterCount(params)
  const panel = <Filters path={path} params={params} result={result} hide={hide} />
  const q = result?.query
  return (
    <div className="grid gap-6 lg:grid-cols-[256px_1fr] lg:gap-8">
      <aside className="hidden lg:block" aria-label="Filters">
        <div className="sticky top-32 max-h-[calc(100vh-9rem)] overflow-y-auto rounded-2xl border border-slate-200 bg-white px-4 py-1">{panel}</div>
      </aside>
      <section className="min-w-0 space-y-4" aria-label="Products">
        {header}
        {q?.corrected_query && (
          <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900" data-testid="corrected-query">
            Showing results for <strong>{q.corrected_query}</strong>
            {q.q && <> instead of <span className="line-through decoration-amber-400">{q.q}</span></>}.
          </p>
        )}
        {q?.mode === "or" && !q.corrected_query && (
          <p className="rounded-xl bg-slate-100 px-4 py-3 text-sm text-slate-700">No product matched every word, so these match some of them.</p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-600" data-testid="result-count" aria-live="polite">
            {result ? <><strong className="text-slate-900">{result.count.toLocaleString("en-IN")}</strong> {result.count === 1 ? "product" : "products"}</> : " "}
          </p>
          <div className="flex items-center gap-2">
            <MobileFilters count={filterCount} resultCount={result?.count ?? 0}>{panel}</MobileFilters>
            <SortSelect value={params.get("sort") ?? "relevance"} />
          </div>
        </div>
        {result && <ActiveFilters path={path} params={params} result={result} />}
        {!result ? (
          <ListingError />
        ) : result.products.length === 0 ? (
          <EmptyState
            icon={<SearchX />}
            title={filterCount ? "No products match these filters" : q?.q ? `No results for “${q.q}”` : "No products here yet"}
            action={
              filterCount ? (
                <ButtonLink href={clearFilters(path, params)} variant="secondary">Clear filters</ButtonLink>
              ) : (
                <ButtonLink href="/" variant="secondary">Back to the homepage</ButtonLink>
              )
            }
          >
            {filterCount ? "Try removing a filter or two." : "Check the spelling or try a more general word."}
          </EmptyState>
        ) : (
          <>
            <ProductGrid products={result.products} ctx={ctx} priorityCount={4} className="lg:grid-cols-3 xl:grid-cols-4" />
            <div className="pt-4">
              <Pagination page={result.page} pages={result.pages} href={(n) => pageHref(path, params, n)} />
            </div>
          </>
        )}
      </section>
    </div>
  )
}

export function ListingSkeleton() {
  return (
    <div className="grid gap-6 lg:grid-cols-[256px_1fr] lg:gap-8">
      <div className="hidden space-y-3 rounded-2xl border border-slate-200 bg-white p-4 lg:block">
        {Array.from({ length: 8 }, (_, i) => <div key={i} className="skeleton h-4" style={{ width: `${50 + ((i * 17) % 45)}%` }} />)}
      </div>
      <div className="space-y-4">
        <div className="skeleton h-8 w-1/3" />
        <div className="flex justify-between"><div className="skeleton h-5 w-28" /><div className="skeleton h-10 w-44" /></div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4" aria-busy="true" aria-label="Loading products">
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="overflow-hidden rounded-2xl border border-slate-200 bg-white" data-testid="skeleton-card">
              <div className="skeleton aspect-square rounded-none" />
              <div className="space-y-2 p-4"><div className="skeleton h-3 w-1/3" /><div className="skeleton h-4 w-full" /><div className="skeleton h-8 w-full" /></div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
