import Link from "next/link"
import { AddToCart } from "@/components/add-to-cart"
import { buttonVariants } from "@/components/ui/button"
import { Badge, Price, ProductImage, RatingSummary } from "@/components/ui/primitives"
import type { ProductCard as Card } from "@/lib/catalog"
import { cn } from "@/lib/cn"
import { WishlistButton } from "./wishlist-button"

export type CardContext = { signedIn: boolean; wishlist: Set<string>; returnTo: string }

/**
 * Product card from the search read model: image, wishlist heart, brand, title, rating, price, seller and a quick
 * action (add one to the cart for a single in-stock variant, otherwise choose options).
 */
export function ProductCard({ product: p, ctx, priority = false }: { product: Card; ctx: CardContext; priority?: boolean }) {
  const href = `/products/${p.handle}`
  const single = p.variant_count <= 1 && p.default_variant_id
  const low = p.in_stock && p.available > 0 && p.available <= 10
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card transition hover:-translate-y-0.5 hover:shadow-lift" data-testid="product-card">
      <div className="relative overflow-hidden bg-slate-100">
        <Link href={href} tabIndex={-1} aria-hidden>
          <ProductImage src={p.thumbnail} alt={p.title} priority={priority} sizes="(min-width: 1024px) 20vw, (min-width: 640px) 33vw, 50vw" className="transition duration-300 group-hover:scale-[1.03]" />
        </Link>
        <div className="absolute right-2 top-2">
          <WishlistButton productId={p.id} title={p.title} saved={ctx.wishlist.has(p.id)} signedIn={ctx.signedIn} returnTo={ctx.returnTo} />
        </div>
        {!p.in_stock ? (
          <Badge tone="neutral" className="absolute left-2 top-2 bg-white/95">Out of stock</Badge>
        ) : low ? (
          <Badge tone="warning" className="absolute left-2 top-2">Only {p.available} left</Badge>
        ) : null}
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-3 sm:p-4">
        {p.brand && <span className="truncate text-xs font-medium uppercase tracking-wide text-slate-500">{p.brand.name}</span>}
        <h3 className="line-clamp-2 min-h-[2.5rem] text-sm font-medium leading-5 text-slate-900">
          <Link href={href} className="hover:text-brand">{p.title}</Link>
        </h3>
        {p.review_count ? <RatingSummary rating={p.rating} count={p.review_count} /> : <span className="text-xs leading-4 text-slate-400">No reviews yet</span>}
        <Price min={p.price.min} max={p.price.max} currency={p.price.currency_code} className="mt-auto pt-1" />
        {p.vendor && (
          <span className="truncate text-xs text-slate-500">
            Sold by <Link href={`/vendors/${p.vendor.code}`} className="font-medium text-slate-700 hover:text-brand hover:underline">{p.vendor.name}</Link>
          </span>
        )}
        <div className="pt-2">
          {single ? (
            <AddToCart
              compact
              variantId={p.default_variant_id!}
              title={p.title}
              signedIn={ctx.signedIn}
              returnTo={ctx.returnTo}
              maxQuantity={p.available || undefined}
              disabled={!p.in_stock}
              disabledLabel="Out of stock"
            />
          ) : (
            <Link href={href} className={cn(buttonVariants({ variant: "secondary", size: "sm" }), "w-full")} data-testid="choose-options">
              Choose options
            </Link>
          )}
        </div>
      </div>
    </article>
  )
}

export function ProductGrid({ products, ctx, className, priorityCount = 0 }: { products: Card[]; ctx: CardContext; className?: string; priorityCount?: number }) {
  return (
    <div className={cn("grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5", className)}>
      {products.map((p, i) => (
        <ProductCard key={p.id} product={p} ctx={ctx} priority={i < priorityCount} />
      ))}
    </div>
  )
}

/** Horizontal scroller of cards (homepage rows, related and recently viewed). */
export function ProductRail({ products, ctx }: { products: Card[]; ctx: CardContext }) {
  return (
    <div className="scrollbar-none -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:gap-4 sm:px-0">
      {products.map((p) => (
        <div key={p.id} className="w-[46%] shrink-0 snap-start sm:w-[31%] lg:w-[23%] xl:w-[18.5%]">
          <ProductCard product={p} ctx={ctx} />
        </div>
      ))}
    </div>
  )
}

export function ProductGridSkeleton({ count = 10 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5" aria-busy="true" aria-label="Loading products">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="skeleton aspect-square rounded-none" />
          <div className="space-y-2 p-4">
            <div className="skeleton h-3 w-1/3" />
            <div className="skeleton h-4 w-full" />
            <div className="skeleton h-4 w-2/3" />
            <div className="skeleton h-8 w-full" />
          </div>
        </div>
      ))}
    </div>
  )
}
