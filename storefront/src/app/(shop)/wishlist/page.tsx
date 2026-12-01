import { Heart } from "lucide-react"
import type { Metadata } from "next"
import { ProductCard } from "@/components/shop/product-card"
import { WishlistButton } from "@/components/shop/wishlist-button"
import { ButtonLink } from "@/components/ui/button"
import { EmptyState } from "@/components/ui/primitives"
import { getWishlist } from "@/lib/catalog"
import { getContext } from "@/lib/medusa"

export const metadata: Metadata = { title: "Wishlist" }

export default async function WishlistPage() {
  const { token } = await getContext()
  if (!token) {
    return (
      <EmptyState
        icon={<Heart />}
        title="Save products you love"
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <ButtonLink href="/login?returnTo=/wishlist">Sign in</ButtonLink>
            <ButtonLink href="/register?returnTo=/wishlist" variant="secondary">Create account</ButtonLink>
          </div>
        }
      >
        Sign in to keep a wishlist across your devices.
      </EmptyState>
    )
  }

  const items = await getWishlist()
  const ctx = { signedIn: true, wishlist: new Set(items.map((i) => i.product_id)), returnTo: "/wishlist" }
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-2xl font-bold sm:text-3xl">Wishlist</h1>
        <span className="text-sm text-slate-500" data-testid="wishlist-count">{items.length} saved {items.length === 1 ? "product" : "products"}</span>
      </div>
      {!items.length ? (
        <EmptyState icon={<Heart />} title="Your wishlist is empty" action={<ButtonLink href="/search">Discover products</ButtonLink>}>
          Tap the heart on any product to save it here for later.
        </EmptyState>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5" data-testid="wishlist-items">
          {items.map((item) =>
            item.available ? (
              <ProductCard key={item.product_id} product={item.product} ctx={ctx} />
            ) : (
              <article key={item.product_id} className="relative flex flex-col justify-between gap-3 rounded-2xl border border-dashed border-slate-300 bg-white p-4" data-testid="wishlist-unavailable">
                <div className="absolute right-2 top-2">
                  <WishlistButton productId={item.product_id} title={item.product.title} saved signedIn returnTo="/wishlist" />
                </div>
                <div className="flex aspect-square items-center justify-center rounded-xl bg-slate-100 text-sm text-slate-400">No longer available</div>
                <div>
                  <h3 className="line-clamp-2 text-sm font-medium text-slate-500">{item.product.title}</h3>
                  <p className="mt-1 text-xs text-slate-400">This product isn&apos;t sold in this catalog right now.</p>
                </div>
              </article>
            )
          )}
        </div>
      )}
    </div>
  )
}
