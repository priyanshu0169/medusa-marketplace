import "./shop.css"
import { Banknote, Heart, LogOut, ShieldCheck, ShoppingCart, Truck } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { CSSProperties, ReactNode, Suspense } from "react"
import { CartBadge } from "@/components/cart-badge"
import { ChannelSwitch } from "@/components/channel-switch"
import { AccountMenu, CategoryMenu, MenuCategory, MobileNav } from "@/components/shop/menus"
import { SearchBox } from "@/components/shop/search-box"
import { SubmitButton } from "@/components/submit-button"
import { Toaster } from "@/components/toaster"
import { buttonVariants } from "@/components/ui/button"
import { UrlToasts } from "@/components/url-toasts"
import { buyerLogout } from "@/app/actions"
import { CategoryNode, getCategories } from "@/lib/catalog"
import { cn } from "@/lib/cn"
import { authHeaders, displayName, getContext, getSdk } from "@/lib/medusa"

export const dynamic = "force-dynamic"

export async function generateMetadata(): Promise<Metadata> {
  const { tenant } = await getContext()
  return {
    title: { default: `${tenant.name} · ${tenant.tagline ?? "Shop from India's sellers"}`, template: `%s · ${tenant.name}` },
    description: `${tenant.name}: products from verified Indian sellers, one cart, cash on delivery.`,
  }
}

async function cartCount() {
  const { cartId } = await getContext()
  if (!cartId) return 0
  try {
    const sdk = await getSdk()
    const { cart } = await sdk.store.cart.retrieve(cartId, { fields: "id,completed_at,items.quantity" }, await authHeaders())
    return cart.completed_at ? 0 : (cart.items ?? []).reduce((a, i) => a + i.quantity, 0)
  } catch {
    return 0
  }
}

/** The category tree for the menus; an unavailable backend only hides the menus. */
async function menuCategories(): Promise<MenuCategory[]> {
  const toMenu = (list: CategoryNode[]): MenuCategory[] =>
    list.map((c) => ({ handle: c.handle, name: c.name, count: c.product_count, children: toMenu(c.children) }))
  try {
    return toMenu(await getCategories())
  } catch {
    return []
  }
}

function SignOut({ className }: { className?: string }) {
  return (
    <form action={buyerLogout}>
      <SubmitButton className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "w-full justify-start gap-3 text-slate-700", className)} pendingText="Signing out…">
        <LogOut className="size-4 text-slate-400" aria-hidden /> Sign out
      </SubmitButton>
    </form>
  )
}

export default async function ShopLayout({ children }: { children: ReactNode }) {
  const { tenant, channel, customer } = await getContext()
  const [count, categories] = await Promise.all([cartCount(), menuCategories()])
  const brand = { "--brand": tenant.primary_color, "--accent": tenant.accent_color } as CSSProperties
  const name = customer ? displayName(customer) : null
  const switcher = <ChannelSwitch codes={tenant.enabled_channels} current={channel.code} className="bg-slate-100" />

  return (
    <div style={brand} className="nx">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:shadow-lift">
        Skip to content
      </a>

      <div className="bg-brand-900 text-white">
        <div className="container-nx flex h-10 items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-2">
            <span className="hidden opacity-80 sm:inline">Shopping as</span>
            <ChannelSwitch codes={tenant.enabled_channels} current={channel.code} className="bg-white/15" />
          </div>
          <ul className="hidden items-center gap-5 opacity-90 md:flex">
            <li className="flex items-center gap-1.5"><Truck className="size-3.5" aria-hidden /> Free delivery across India</li>
            <li className="flex items-center gap-1.5"><Banknote className="size-3.5" aria-hidden /> Cash on delivery</li>
            <li className="flex items-center gap-1.5"><ShieldCheck className="size-3.5" aria-hidden /> Verified sellers</li>
          </ul>
          <Link href="/vendor" className="font-medium hover:underline">Sell on {tenant.name}</Link>
        </div>
      </div>

      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/85">
        <div className="container-nx flex h-16 items-center gap-3 lg:gap-6">
          <MobileNav categories={categories} signedIn={!!customer} name={name} channelSwitch={switcher} signOut={<SignOut />} />
          <Link href="/" className="flex shrink-0 items-center gap-2" aria-label={`${tenant.name} home`}>
            <span className="flex size-9 items-center justify-center rounded-xl bg-brand text-lg font-bold text-white" aria-hidden>
              {tenant.logo_text.slice(0, 1)}
            </span>
            <span className="hidden flex-col leading-tight sm:flex">
              <span className="text-lg font-bold tracking-tight text-slate-900">{tenant.logo_text}</span>
              {tenant.tagline && <span className="text-[11px] text-slate-500">{tenant.tagline}</span>}
            </span>
          </Link>
          <div className="hidden lg:block">
            <CategoryMenu categories={categories} />
          </div>
          <Suspense fallback={<div className="hidden h-11 flex-1 rounded-full border border-slate-200 lg:block" />}>
            <SearchBox className="hidden flex-1 lg:block" />
          </Suspense>
          <div className="ml-auto flex items-center gap-1 lg:ml-0">
            {customer ? (
              <>
                <span className="sr-only" data-testid="buyer-name">{name}</span>
                <AccountMenu name={name!} signOut={<SignOut />} />
              </>
            ) : (
              <div className="flex items-center gap-1">
                <Link href="/login" className={buttonVariants({ variant: "ghost", size: "sm" })}>Sign in</Link>
                <Link href="/register" className={cn(buttonVariants({ size: "sm" }), "hidden sm:inline-flex")}>Create account</Link>
              </div>
            )}
            <Link href="/wishlist" className="relative rounded-lg p-2 text-slate-700 hover:bg-slate-100" aria-label="Wishlist">
              <Heart className="size-6" />
            </Link>
            <Link href="/cart" className="relative flex items-center gap-2 rounded-lg p-2 text-slate-700 hover:bg-slate-100" aria-label={`Cart, ${count} items`}>
              <ShoppingCart className="size-6" />
              <CartBadge count={count} renderedAt={Date.now()} />
            </Link>
          </div>
        </div>
        <div className="container-nx pb-3 lg:hidden">
          <Suspense fallback={<div className="h-11 rounded-full border border-slate-200" />}>
            <SearchBox />
          </Suspense>
        </div>
        {categories.length > 0 && (
          <nav aria-label="Top categories" className="hidden border-t border-slate-100 lg:block">
            <ul className="container-nx scrollbar-none flex h-10 items-center gap-6 overflow-x-auto text-sm text-slate-600">
              {categories.map((c) => (
                <li key={c.handle} className="shrink-0">
                  <Link href={`/c/${c.handle}`} className="hover:text-brand">{c.name}</Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </header>

      <main id="main" className="container-nx flex-1 py-6 sm:py-8">{children}</main>

      <footer className="mt-12 border-t border-slate-200 bg-white">
        <div className="container-nx grid gap-8 py-10 sm:grid-cols-2 lg:grid-cols-5">
          <div className="lg:col-span-2">
            <div className="flex items-center gap-2 text-lg font-bold">
              <span className="flex size-8 items-center justify-center rounded-lg bg-brand text-white" aria-hidden>{tenant.logo_text.slice(0, 1)}</span>
              {tenant.name}
            </div>
            <p className="mt-3 max-w-sm text-sm text-slate-600">
              {tenant.tagline} Products from verified Indian sellers in one cart, with GST invoices for businesses and cash on delivery.
            </p>
            <ul className="mt-4 flex flex-wrap gap-3 text-xs text-slate-500">
              <li className="flex items-center gap-1"><Truck className="size-3.5" aria-hidden /> Free delivery</li>
              <li className="flex items-center gap-1"><Banknote className="size-3.5" aria-hidden /> Cash on delivery</li>
              <li className="flex items-center gap-1"><ShieldCheck className="size-3.5" aria-hidden /> Verified sellers</li>
            </ul>
          </div>
          <div>
            <h3 className="text-sm font-semibold">Shop</h3>
            <ul className="mt-3 space-y-2 text-sm text-slate-600">
              {categories.slice(0, 5).map((c) => (
                <li key={c.handle}><Link href={`/c/${c.handle}`} className="hover:text-brand">{c.name}</Link></li>
              ))}
              <li><Link href="/search" className="hover:text-brand">All products</Link></li>
            </ul>
          </div>
          <div>
            <h3 className="text-sm font-semibold">Your account</h3>
            <ul className="mt-3 space-y-2 text-sm text-slate-600">
              <li><Link href="/account" className="hover:text-brand">My account</Link></li>
              <li><Link href="/orders" className="hover:text-brand">Orders and tracking</Link></li>
              <li><Link href="/wishlist" className="hover:text-brand">Wishlist</Link></li>
              <li><Link href="/cart" className="hover:text-brand">Cart</Link></li>
              <li><Link href="/account/business" className="hover:text-brand">Business account</Link></li>
            </ul>
          </div>
          <div>
            <h3 className="text-sm font-semibold">Sell</h3>
            <ul className="mt-3 space-y-2 text-sm text-slate-600">
              <li><Link href="/vendor/register" className="hover:text-brand">Become a seller</Link></li>
              <li><Link href="/vendor" className="hover:text-brand">Seller login</Link></li>
            </ul>
            <h3 className="mt-6 text-sm font-semibold">About this demo</h3>
            <ul className="mt-3 space-y-2 text-sm text-slate-600">
              <li><Link href="/credits" className="hover:text-brand">Photo credits</Link></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-slate-100">
          <div className="container-nx flex flex-col gap-2 py-4 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
            <p>Demo marketplace built on Medusa. Brands and sellers are fictional, ratings and reviews are seeded demo data, and payments are simulated.</p>
            <p>Channel: <code data-testid="active-channel" className="rounded bg-slate-100 px-1.5 py-0.5">{channel.name}</code></p>
          </div>
        </div>
      </footer>

      <Toaster />
      <Suspense>
        <UrlToasts />
      </Suspense>
    </div>
  )
}
