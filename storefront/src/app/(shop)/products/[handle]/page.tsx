import { BadgeCheck, Banknote, ChevronRight, ShieldCheck, Truck } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { cache } from "react"
import { ProductPurchase, type PurchaseVariant } from "@/components/product-purchase"
import { Gallery } from "@/components/shop/gallery"
import { ProductRail } from "@/components/shop/product-card"
import { RecordView } from "@/components/shop/record-view"
import { Reviews } from "@/components/shop/reviews"
import { WishlistButton } from "@/components/shop/wishlist-button"
import { Breadcrumbs, RatingStars, SectionHeader } from "@/components/ui/primitives"
import { getProductExtras, getReviews, getVendor, ProductExtras, ReviewSort, searchProducts } from "@/lib/catalog"
import { getContext, getSdk, money } from "@/lib/medusa"
import { optionGroups, type OfferInput, pickVariant, sellableVariants, variantAvailability, variantOptionMap } from "@/lib/product"
import { photoCredit } from "@/lib/photo-credits"
import { cardContext, recentlyViewed } from "@/lib/shop"

const PRODUCT_FIELDS =
  "*variants.calculated_price,+variants.inventory_quantity,*variants.options,*options,*options.values,*images"

/**
 * Product by handle (scoped to the active channel by its publishable key), the vendor offers and the marketplace
 * extras (brand, seller, category path, specifications), in parallel. Cached per request so generateMetadata and the
 * page share one load. Returns null when the product isn't sellable in this channel; backend errors are thrown to the
 * shop error boundary.
 */
const loadProductPage = cache(async (handle: string) => {
  const { region } = await getContext()
  const sdk = await getSdk()
  const [{ products }, { offers }, extras] = await Promise.all([
    sdk.store.product.list({ handle, region_id: region.id, limit: 1, fields: PRODUCT_FIELDS }),
    sdk.client.fetch<{ offers: OfferInput[] }>("/store/marketplace/offers"),
    getProductExtras(handle),
  ])
  const product = products[0]
  if (!product || product.handle !== handle) {
    return null
  }
  // Keep only this product's offers server-side; the rest never reaches the page.
  const ids = new Set((product.variants ?? []).map((v) => v.id))
  const offerByVariant = new Map(offers.filter((o) => ids.has(o.variant_id)).map((o) => [o.variant_id, o]))
  return { product, sellable: sellableVariants(product, offerByVariant), extras }
})

type Props = {
  params: Promise<{ handle: string }>
  searchParams: Promise<{ variant?: string | string[]; rsort?: string; rpage?: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { handle } = await params
  const data = await loadProductPage(handle)
  if (!data?.sellable.length) return { title: "Product not found" }
  const { product } = data
  return {
    title: product.title,
    description: product.description?.slice(0, 160) ?? undefined,
    openGraph: { title: product.title, images: product.thumbnail ? [product.thumbnail] : undefined },
  }
}

const REVIEW_SORTS: ReviewSort[] = ["newest", "highest", "lowest"]

function formatSpec(s: ProductExtras["specifications"][number]) {
  if (typeof s.value === "boolean") return s.value ? "Yes" : "No"
  if (s.value === null || s.value === "") return "—"
  return s.unit ? `${s.value} ${s.unit}` : String(s.value)
}

export default async function ProductPage({ params, searchParams }: Props) {
  const { handle } = await params
  const sp = await searchParams
  const { region, token } = await getContext()
  const data = await loadProductPage(handle)
  // Unknown handle, another channel's product, or nothing sellable: the same not-found page.
  const pick = data ? pickVariant(data.sellable, typeof sp.variant === "string" ? sp.variant : null) : null
  if (!data || !pick) {
    notFound()
  }
  const { product, sellable, extras } = data
  const sort = REVIEW_SORTS.includes(sp.rsort as ReviewSort) ? (sp.rsort as ReviewSort) : "newest"
  const rpage = Math.min(500, Math.max(1, Number.parseInt(sp.rpage ?? "1", 10) || 1))
  const leaf = extras?.category_path.at(-1)

  const [reviews, ctx, related, recent, vendor] = await Promise.all([
    getReviews(handle, sort, rpage),
    cardContext(`/products/${handle}`),
    leaf
      ? searchProducts(new URLSearchParams({ category: leaf.handle, sort: "popular", limit: "11" }))
          .then((r) => r.products.filter((p) => p.handle !== handle).slice(0, 10))
          .catch(() => [])
      : Promise.resolve([]),
    recentlyViewed(handle),
    extras?.vendor ? getVendor(extras.vendor.code).catch(() => null) : Promise.resolve(null),
  ])

  const variants: PurchaseVariant[] = sellable.map((s) => ({
    id: s.variant.id,
    title: s.variant.title ?? null,
    options: variantOptionMap(s.variant, product),
    priceLabel: money(s.price, region.currency_code),
    vendorName: s.vendor.name,
    availability: variantAvailability(s.variant),
  }))
  const singleVariant = (product.variants ?? []).length <= 1
  const images = [...new Set([product.thumbnail, ...(product.images ?? []).map((i) => i.url)].filter((u): u is string => Boolean(u)))]
  // Catalog photos are representative stock photography: caption each with its source and license.
  const credits = images.map((src) => {
    const c = photoCredit(src)
    if (!c) return null
    const by = c.author ? `${c.author}, ` : ""
    const where = c.source === "pexels" ? "Pexels" : c.source === "unsplash" ? "Unsplash" : "Wikimedia Commons"
    return { text: c.attribution_required ? `${by}${c.license} (${where})` : `${by}${where}`, href: c.page_url }
  })
  const reviewHref = (s: ReviewSort, p: number) => {
    const q = new URLSearchParams()
    if (typeof sp.variant === "string") q.set("variant", sp.variant)
    if (s !== "newest") q.set("rsort", s)
    if (p > 1) q.set("rpage", String(p))
    return `/products/${handle}${q.size ? `?${q}` : ""}#reviews`
  }

  return (
    <div className="space-y-12">
      <RecordView handle={handle} />
      <Breadcrumbs
        items={[
          { label: "Home", href: "/" },
          ...(extras?.category_path ?? []).map((c) => ({ label: c.name, href: `/c/${c.handle}` })),
          { label: product.title },
        ]}
      />

      <article className="grid gap-8 lg:grid-cols-2 lg:gap-12" data-testid="product-detail">
        <div className="lg:sticky lg:top-32 lg:self-start">
          <Gallery images={images} title={product.title} credits={credits} />
        </div>
        <div className="space-y-6">
          <div className="space-y-2">
            {extras?.brand && (
              <Link href={`/search?brand=${extras.brand.slug}`} className="text-sm font-semibold uppercase tracking-wide text-brand hover:underline" data-testid="product-brand">
                {extras.brand.name}
              </Link>
            )}
            <h1 className="text-2xl font-bold leading-tight sm:text-3xl" data-testid="product-title">{product.title}</h1>
            <a href="#reviews" className="inline-flex items-center gap-2 text-sm text-slate-600 hover:text-brand">
              {reviews.summary.count ? (
                <>
                  <RatingStars value={reviews.summary.average ?? 0} size={16} />
                  <strong className="text-slate-900">{(reviews.summary.average ?? 0).toFixed(1)}</strong>
                  <span className="underline-offset-2 hover:underline">{reviews.summary.count} {reviews.summary.count === 1 ? "review" : "reviews"}</span>
                </>
              ) : (
                <span className="underline-offset-2 hover:underline">No reviews yet · Write the first one</span>
              )}
            </a>
          </div>

          <ProductPurchase
            handle={product.handle}
            productTitle={product.title}
            groups={singleVariant ? [] : optionGroups(product)}
            variants={variants}
            initialId={pick.selected.variant.id}
            notice={pick.notice}
            signedIn={!!token}
            aside={<WishlistButton variant="button" productId={product.id} title={product.title} saved={ctx.wishlist.has(product.id)} signedIn={!!token} returnTo={`/products/${handle}`} />}
          />

          <ul className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-sm sm:grid-cols-2">
            <li className="flex items-start gap-3"><Truck className="mt-0.5 size-5 shrink-0 text-brand" aria-hidden /><span><strong className="block">Free delivery</strong><span className="text-slate-500">Ships from the seller within India</span></span></li>
            <li className="flex items-start gap-3"><Banknote className="mt-0.5 size-5 shrink-0 text-brand" aria-hidden /><span><strong className="block">Cash on delivery</strong><span className="text-slate-500">Pay the courier when it arrives</span></span></li>
            <li className="flex items-start gap-3"><BadgeCheck className="mt-0.5 size-5 shrink-0 text-brand" aria-hidden /><span><strong className="block">Verified seller</strong><span className="text-slate-500">Every seller is checked by NexaMart</span></span></li>
            <li className="flex items-start gap-3"><ShieldCheck className="mt-0.5 size-5 shrink-0 text-brand" aria-hidden /><span><strong className="block">Secure checkout</strong><span className="text-slate-500">GST invoice for business buyers</span></span></li>
          </ul>

          {extras?.vendor && (
            <Link href={`/vendors/${extras.vendor.code}`} className="group flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 transition hover:border-brand-200 hover:shadow-card" data-testid="seller-card">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-brand-100 text-lg font-bold text-brand-800" aria-hidden>{extras.vendor.name.slice(0, 1)}</span>
              <span className="min-w-0 flex-1">
                <span className="text-xs text-slate-500">Sold by</span>
                <span className="flex items-center gap-1 font-semibold text-slate-900">{extras.vendor.name} <BadgeCheck className="size-4 text-brand" aria-label="Verified seller" /></span>
                {vendor && vendor.rating !== null && vendor.review_count > 0 ? (
                  <span className="flex items-center gap-1.5 text-xs text-slate-600"><RatingStars value={vendor.rating} size={12} /> {vendor.rating.toFixed(1)} seller rating · {vendor.review_count} reviews</span>
                ) : (
                  <span className="text-xs text-slate-500">New seller</span>
                )}
              </span>
              <span className="flex items-center gap-1 text-sm font-medium text-brand">Visit store <ChevronRight className="size-4 transition group-hover:translate-x-0.5" aria-hidden /></span>
            </Link>
          )}
        </div>
      </article>

      <div className="grid gap-8 lg:grid-cols-2 lg:gap-12">
        {product.description && (
          <section aria-labelledby="desc-title">
            <h2 id="desc-title" className="text-xl font-semibold">About this product</h2>
            <p className="mt-3 whitespace-pre-line text-sm leading-7 text-slate-700" data-testid="product-description">{product.description}</p>
          </section>
        )}
        {extras && extras.specifications.length > 0 && (
          <section aria-labelledby="spec-title">
            <h2 id="spec-title" className="text-xl font-semibold">Specifications</h2>
            <dl className="mt-3 divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white text-sm" data-testid="specifications">
              {extras.specifications.map((s) => (
                <div key={s.key} className="grid grid-cols-[40%_1fr] gap-4 px-4 py-2.5 odd:bg-slate-50">
                  <dt className="text-slate-500">{s.label}</dt>
                  <dd className="font-medium text-slate-900">{formatSpec(s)}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}
      </div>

      <Reviews handle={handle} data={reviews} sort={sort} signedIn={!!token} href={reviewHref} />

      {related.length > 0 && (
        <section>
          <SectionHeader title="More like this" subtitle={leaf ? `Popular in ${leaf.name}` : undefined} action={leaf && <Link href={`/c/${leaf.handle}`} className="text-sm font-medium text-brand hover:underline">See all</Link>} />
          <ProductRail products={related} ctx={ctx} />
        </section>
      )}

      {recent.length > 0 && (
        <section>
          <SectionHeader title="Recently viewed" />
          <ProductRail products={recent} ctx={ctx} />
        </section>
      )}
    </div>
  )
}
