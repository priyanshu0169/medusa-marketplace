import { BadgeCheck, CalendarDays, MapPin, Package, Star } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { cache } from "react"
import { Listing } from "@/components/shop/listing"
import { Breadcrumbs, RatingStars } from "@/components/ui/primitives"
import { getVendor, SearchResult, searchProducts } from "@/lib/catalog"
import { hrefWith, listingParams, RawParams } from "@/lib/search-url"
import { cardContext } from "@/lib/shop"

type Props = { params: Promise<{ code: string }>; searchParams: Promise<RawParams> }

const loadVendor = cache((code: string) => (/^[a-z0-9][a-z0-9-]{0,119}$/.test(code) ? getVendor(code) : Promise.resolve(null)))

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const vendor = await loadVendor((await params).code).catch(() => null)
  return { title: vendor ? `${vendor.name} · Seller` : "Seller not found" }
}

export default async function VendorPage({ params, searchParams }: Props) {
  const { code } = await params
  const vendor = await loadVendor(code)
  if (!vendor) notFound()

  const urlParams = listingParams(await searchParams)
  urlParams.delete("vendor") // the seller is the page itself
  const apiParams = new URLSearchParams(urlParams)
  apiParams.set("vendor", code)
  let result: SearchResult | null = null
  try {
    result = await searchProducts(apiParams)
  } catch {
    result = null
  }
  const base = `/vendors/${code}`
  const ctx = await cardContext(hrefWith(base, urlParams))
  const since = new Date(vendor.member_since).toLocaleDateString("en-IN", { month: "long", year: "numeric" })
  const place = [vendor.city, vendor.state].filter(Boolean).join(", ")

  return (
    <div className="space-y-6">
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Sellers" }, { label: vendor.name }]} />
      <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-card" data-testid="vendor-profile">
        <div className="h-24 bg-gradient-to-r from-brand-800 via-brand to-brand-600 sm:h-32" aria-hidden />
        <div className="flex flex-col gap-5 px-5 pb-6 sm:flex-row sm:items-end sm:px-8">
          <span className="-mt-10 flex size-20 shrink-0 items-center justify-center rounded-2xl border-4 border-white bg-brand-100 text-3xl font-bold text-brand-800 shadow-card sm:-mt-12 sm:size-24" aria-hidden>
            {vendor.name.slice(0, 1)}
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="flex items-center gap-2 text-2xl font-bold sm:text-3xl">
              {vendor.name} <BadgeCheck className="size-6 shrink-0 text-brand" aria-label="Verified seller" />
            </h1>
            {vendor.description && <p className="mt-1 max-w-3xl text-sm text-slate-600">{vendor.description}</p>}
            <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-600">
              {vendor.rating !== null && vendor.review_count > 0 ? (
                <li className="flex items-center gap-1.5" data-testid="vendor-rating">
                  <RatingStars value={vendor.rating} /> <strong className="text-slate-900">{vendor.rating.toFixed(1)}</strong> ({vendor.review_count} reviews)
                </li>
              ) : (
                <li className="flex items-center gap-1.5"><Star className="size-4 text-slate-400" aria-hidden /> No reviews yet</li>
              )}
              <li className="flex items-center gap-1.5"><Package className="size-4 text-slate-400" aria-hidden /> {vendor.product_count} products</li>
              {place && <li className="flex items-center gap-1.5"><MapPin className="size-4 text-slate-400" aria-hidden /> {place}</li>}
              <li className="flex items-center gap-1.5"><CalendarDays className="size-4 text-slate-400" aria-hidden /> Selling since {since}</li>
            </ul>
          </div>
        </div>
        {vendor.top_categories.length > 0 && (
          <div className="flex flex-wrap gap-2 border-t border-slate-100 px-5 py-4 sm:px-8">
            <span className="py-1 text-sm text-slate-500">Top categories:</span>
            {vendor.top_categories.map((c) => (
              <Link key={c.handle} href={`/c/${c.handle}?vendor=${code}`} className="rounded-full bg-slate-100 px-3 py-1 text-sm text-slate-700 hover:bg-brand-50 hover:text-brand">
                {c.name} <span className="text-slate-400">{c.count}</span>
              </Link>
            ))}
          </div>
        )}
      </section>
      <Listing
        path={base}
        params={urlParams}
        result={result}
        ctx={ctx}
        hide={["vendor"]}
        header={<h2 className="text-xl font-semibold">Products from {vendor.name}</h2>}
      />
    </div>
  )
}
