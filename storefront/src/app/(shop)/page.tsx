import { ArrowRight, BadgeCheck, Banknote, Building2, FileText, ShieldCheck, Store, Truck } from "lucide-react"
import { imageSources } from "@/lib/media"
import Link from "next/link"
import { redirect } from "next/navigation"
import { ProductRail } from "@/components/shop/product-card"
import { ButtonLink } from "@/components/ui/button"
import { RatingSummary, SectionHeader } from "@/components/ui/primitives"
import { FacetValue, getHome, HomeSections, searchProducts } from "@/lib/catalog"
import { getContext } from "@/lib/medusa"
import { cardContext, recentlyViewed } from "@/lib/shop"

const HERO = {
  consumer: {
    eyebrow: "Shop India's independent sellers",
    title: "Everyday essentials, style and tech, delivered to your door",
    body: "Products from independent sellers across India, approved before they go live. One cart, free delivery and cash on delivery.",
  },
  business: {
    eyebrow: "NexaMart Business",
    title: "Supplies for your business, with GST invoices",
    body: "Office, pantry, packaging and equipment from verified sellers. Business pricing, invoices and one checkout.",
  },
}

export default async function HomePage({ searchParams }: { searchParams: Promise<{ vendor?: string | string[] }> }) {
  const { vendor } = await searchParams
  // The Phase 1 catalog linked suppliers as /?vendor=<code>; their page is now /vendors/<code>.
  if (typeof vendor === "string" && /^[a-z0-9][a-z0-9-]{0,119}$/.test(vendor)) redirect(`/vendors/${vendor}`)

  const { channel, customer } = await getContext()
  const [home, ctx, recent, brands] = await Promise.all([getHome(), cardContext("/"), recentlyViewed(), featuredBrands()])
  const hero = channel.code === "business" ? HERO.business : HERO.consumer

  return (
    <div className="space-y-12 sm:space-y-16">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-900 via-brand-800 to-brand text-white">
        <div aria-hidden className="absolute -right-24 -top-24 size-80 rounded-full bg-accent/30 blur-3xl" />
        <div aria-hidden className="absolute -bottom-32 left-1/3 size-80 rounded-full bg-white/10 blur-3xl" />
        <div className="relative grid gap-8 px-6 py-10 sm:px-10 sm:py-14 lg:grid-cols-[1.3fr_1fr] lg:items-center">
          <div>
            <p className="text-sm font-medium uppercase tracking-wider text-accent-100">{hero.eyebrow}</p>
            <h1 className="mt-3 text-3xl font-bold leading-tight sm:text-4xl lg:text-5xl">{hero.title}</h1>
            <p className="mt-4 max-w-xl text-base text-white/80 sm:text-lg">{hero.body}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <ButtonLink href="/search?sort=popular" variant="accent" size="lg">
                Shop best sellers <ArrowRight aria-hidden />
              </ButtonLink>
              {!customer ? (
                <ButtonLink href="/register" size="lg" className="border border-white/30 bg-white/10 hover:bg-white/20">Create a free account</ButtonLink>
              ) : channel.code === "consumer" ? (
                <ButtonLink href="/account/business" size="lg" className="border border-white/30 bg-white/10 hover:bg-white/20">Buying for a business?</ButtonLink>
              ) : null}
            </div>
          </div>
          <ul className="hidden grid-cols-2 gap-3 text-sm sm:grid">
            {[
              { icon: Truck, title: "Free delivery", body: "On every order, across India" },
              { icon: Banknote, title: "Cash on delivery", body: "Pay when it arrives" },
              { icon: ShieldCheck, title: "Verified sellers", body: "Every seller is checked" },
              { icon: FileText, title: "GST invoices", body: "For verified businesses" },
            ].map((f) => (
              <li key={f.title} className="rounded-2xl bg-white/10 p-4 backdrop-blur">
                <f.icon className="size-6 text-accent" aria-hidden />
                <div className="mt-2 font-semibold">{f.title}</div>
                <div className="text-white/70">{f.body}</div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <FeaturedCategories categories={home.featured_categories} />

      {home.best_sellers.length > 0 && (
        <section>
          <SectionHeader title="Best sellers" subtitle="What shoppers are buying most" action={<SeeAll href="/search?sort=popular" />} />
          <ProductRail products={home.best_sellers} ctx={ctx} />
        </section>
      )}

      {home.top_rated.length > 0 && (
        <section>
          <SectionHeader title="Top rated" subtitle="Loved by customers, rated 4 stars and up" action={<SeeAll href="/search?sort=rating" />} />
          <ProductRail products={home.top_rated} ctx={ctx} />
        </section>
      )}

      <BusinessBanner channel={channel.code} />

      {home.new_arrivals.length > 0 && (
        <section>
          <SectionHeader title="New arrivals" subtitle="Just listed by our sellers" action={<SeeAll href="/search?sort=newest" />} />
          <ProductRail products={home.new_arrivals} ctx={ctx} />
        </section>
      )}

      <FeaturedBrands brands={brands} />

      <FeaturedVendors vendors={home.featured_vendors} />

      {recent.length > 0 && (
        <section>
          <SectionHeader title="Recently viewed" subtitle="Pick up where you left off" />
          <ProductRail products={recent} ctx={ctx} />
        </section>
      )}
    </div>
  )
}

function SeeAll({ href }: { href: string }) {
  return (
    <Link href={href} className="flex shrink-0 items-center gap-1 text-sm font-medium text-brand hover:underline">
      See all <ArrowRight className="size-4" aria-hidden />
    </Link>
  )
}

function FeaturedCategories({ categories }: { categories: HomeSections["featured_categories"] }) {
  if (!categories.length) return null
  return (
    <section>
      <SectionHeader title="Shop by category" action={<SeeAll href="/search" />} />
      {/* A swipeable row on phones; on wider screens the tiles share the row instead of leaving one orphaned below. */}
      <ul className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))] sm:gap-4 sm:overflow-visible sm:px-0 [&>li]:w-32 [&>li]:shrink-0 [&>li]:snap-start sm:[&>li]:w-auto">
        {categories.map((c) => (
          <li key={c.handle}>
            <Link href={`/c/${c.handle}`} className="group flex h-full flex-col items-center gap-2 rounded-2xl border border-slate-200 bg-white p-3 text-center shadow-card transition hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-lift" data-testid="featured-category">
              <div className="aspect-square w-full overflow-hidden rounded-xl bg-brand-50">
                {c.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img {...imageSources(c.image, "small")} alt="" width={160} height={160} loading="lazy" decoding="async" className="size-full object-cover transition duration-300 group-hover:scale-105" />
                ) : null}
              </div>
              <span className="line-clamp-2 text-sm font-medium text-slate-800 group-hover:text-brand">{c.name}</span>
              <span className="text-xs text-slate-500">{c.count} products</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

function FeaturedVendors({ vendors }: { vendors: HomeSections["featured_vendors"] }) {
  if (!vendors.length) return null
  return (
    <section>
      <SectionHeader title="Featured sellers" subtitle="Independent businesses selling on NexaMart" />
      <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {vendors.map((v) => (
          <li key={v.code}>
            <Link href={`/vendors/${v.code}`} className="flex h-full flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-card transition hover:border-brand-200 hover:shadow-lift sm:flex-row sm:items-center sm:gap-4 sm:p-4" data-testid="featured-vendor">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-100 text-lg font-bold text-brand-800 sm:size-12" aria-hidden>
                {v.name.slice(0, 1)}
              </span>
              <span className="min-w-0">
                <span className="flex items-center gap-1 font-semibold leading-snug text-slate-900">
                  <span className="truncate">{v.name}</span> <BadgeCheck className="size-4 shrink-0 text-brand" aria-label="Verified seller" />
                </span>
                <span className="block text-xs text-slate-500">{v.product_count} products</span>
                {v.rating !== null && <RatingSummary rating={v.rating} count={v.review_count} className="mt-1" />}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Brands with the most listed products in this channel, from the search facets (real counts, nothing curated by hand). */
async function featuredBrands(): Promise<FacetValue[]> {
  try {
    const { facets } = await searchProducts(new URLSearchParams({ limit: "1" }))
    return [...facets.brands].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)).slice(0, 12)
  } catch {
    return [] // the section is optional; the rest of the page still renders
  }
}

function FeaturedBrands({ brands }: { brands: FacetValue[] }) {
  if (brands.length < 4) return null
  return (
    <section>
      <SectionHeader title="Featured brands" subtitle="Brands with the widest range on NexaMart" />
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
        {brands.map((b) => (
          <li key={b.value}>
            <Link
              href={`/search?brand=${encodeURIComponent(b.value)}`}
              className="flex h-full flex-col justify-center rounded-xl border border-slate-200 bg-white px-4 py-3 transition hover:border-brand-200 hover:bg-brand-50/40"
              data-testid="featured-brand"
            >
              <span className="truncate font-semibold tracking-tight text-slate-900">{b.label}</span>
              <span className="text-xs text-slate-500">{b.count} {b.count === 1 ? "product" : "products"}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

function BusinessBanner({ channel }: { channel: string }) {
  const business = channel === "business"
  return (
    <section className="grid gap-4 overflow-hidden rounded-3xl border border-accent-100 bg-accent-50 p-6 sm:grid-cols-[auto_1fr_auto] sm:items-center sm:p-8">
      <span className="flex size-14 items-center justify-center rounded-2xl bg-accent text-slate-900" aria-hidden>
        {business ? <Store className="size-7" /> : <Building2 className="size-7" />}
      </span>
      <div>
        <h2 className="text-xl font-semibold">{business ? "Sell to businesses across India" : "Buying for your business?"}</h2>
        <p className="mt-1 text-sm text-slate-600">
          {business
            ? "List your products on NexaMart and reach shops, offices and clinics. Onboarding takes minutes."
            : "Verify your GSTIN to get business pricing, GST invoices and pay-by-invoice on approved accounts."}
        </p>
      </div>
      <ButtonLink href={business ? "/vendor/register" : "/account/business"} variant="primary" size="lg">
        {business ? "Become a seller" : "Set up a business account"}
      </ButtonLink>
    </section>
  )
}
