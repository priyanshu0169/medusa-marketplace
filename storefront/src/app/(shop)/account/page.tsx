import { ArrowRight, BadgeCheck, Building2, Clock, Heart, MapPin, Package } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { ProductRail } from "@/components/shop/product-card"
import { Badge, Card, SectionHeader } from "@/components/ui/primitives"
import { getWishlist } from "@/lib/catalog"
import { authHeaders, displayName, getBusinessVerification, getContext, getSdk, money } from "@/lib/medusa"
import { orderStatus } from "@/lib/order-status"
import { cardContext, recentlyViewed } from "@/lib/shop"
import { OrderSummary, toneBadge } from "@/lib/order-status"

export const metadata: Metadata = { title: "My account" }

export default async function AccountPage() {
  const { customer } = await getContext()
  if (!customer) redirect("/login?returnTo=/account")

  const sdk = await getSdk()
  const headers = await authHeaders()
  const [orders, verification, addresses, wishlist, recent, ctx] = await Promise.all([
    sdk.client.fetch<{ orders: OrderSummary[] }>("/store/marketplace/orders", { headers }).then((r) => r.orders).catch(() => []),
    getBusinessVerification(),
    sdk.store.customer.listAddress({ limit: 50 }, headers).then((r) => r.addresses).catch(() => []),
    getWishlist().catch(() => []),
    recentlyViewed(),
    cardContext("/account"),
  ])
  const app = verification.application
  const defaultAddress = addresses.find((a) => a.is_default_shipping)

  const tile = "flex flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-card transition hover:border-brand-200 hover:shadow-lift"
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold sm:text-3xl">Hello, {customer.first_name || displayName(customer)}</h1>
        <p className="mt-1 text-sm text-slate-600" data-testid="account-email">{customer.email}</p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Link href="/orders" className={tile}>
          <Package className="size-5 text-brand" aria-hidden />
          <span className="text-2xl font-bold">{orders.length}</span>
          <span className="text-sm text-slate-600">Orders</span>
        </Link>
        <Link href="/wishlist" className={tile}>
          <Heart className="size-5 text-brand" aria-hidden />
          <span className="text-2xl font-bold" data-testid="account-wishlist-count">{wishlist.length}</span>
          <span className="text-sm text-slate-600">Saved products</span>
        </Link>
        <Link href="/account/addresses" className={tile}>
          <MapPin className="size-5 text-brand" aria-hidden />
          <span className="text-2xl font-bold" data-testid="account-address-count">{addresses.length}</span>
          <span className="truncate text-sm text-slate-600">{defaultAddress ? `Default: ${defaultAddress.city}` : "Saved addresses"}</span>
        </Link>
        <Link href="/account/business" className={tile} data-testid="account-business">
          <Building2 className="size-5 text-brand" aria-hidden />
          {verification.verified ? (
            <>
              <Badge tone="success" className="self-start"><BadgeCheck className="size-3.5" aria-hidden /> Verified business</Badge>
              <span className="truncate text-sm text-slate-600">{app?.legal_name}</span>
            </>
          ) : app?.status === "pending" ? (
            <>
              <Badge tone="warning" className="self-start"><Clock className="size-3.5" aria-hidden /> Verification pending</Badge>
              <span className="truncate text-sm text-slate-600">{app.legal_name}</span>
            </>
          ) : (
            <>
              <span className="font-semibold">Business account</span>
              <span className="text-sm text-slate-600">{app?.status === "rejected" ? "Application not approved" : "Verify your GSTIN"}</span>
            </>
          )}
        </Link>
      </div>

      <section>
        <SectionHeader
          title="Recent orders"
          action={orders.length > 0 && <Link href="/orders" className="flex items-center gap-1 text-sm font-medium text-brand hover:underline">All orders <ArrowRight className="size-4" aria-hidden /></Link>}
        />
        {orders.length ? (
          <Card className="divide-y divide-slate-100">
            {orders.slice(0, 3).map((o) => {
              const st = orderStatus(o.routing_status)
              return (
                <Link key={o.order_id} href={`/orders/${o.order_id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 p-4 text-sm hover:bg-slate-50">
                  <strong className="w-28">Order #{o.display_id}</strong>
                  <span className="text-slate-500">{new Date(o.created_at).toLocaleDateString("en-IN", { dateStyle: "medium" })}</span>
                  <Badge tone={toneBadge(st.tone)}>{st.label}</Badge>
                  <span className="ml-auto font-semibold">{money(o.buyer_total, o.currency_code)}</span>
                </Link>
              )
            })}
          </Card>
        ) : (
          <Card className="p-6 text-sm text-slate-600">
            No orders yet. <Link href="/search" className="font-medium text-brand hover:underline">Start shopping</Link>
          </Card>
        )}
      </section>

      <section>
        <SectionHeader title="Your details" action={<Link href="/account/profile" className="text-sm font-medium text-brand hover:underline">Edit</Link>} />
        <Card className="grid gap-4 p-5 text-sm sm:grid-cols-3">
          <div><span className="block text-xs text-slate-500">Name</span>{displayName(customer)}</div>
          <div><span className="block text-xs text-slate-500">Mobile</span>{customer.phone || <span className="text-slate-400">Not added</span>}</div>
          <div><span className="block text-xs text-slate-500">Company</span>{customer.company_name || <span className="text-slate-400">—</span>}</div>
        </Card>
      </section>

      {recent.length > 0 && (
        <section>
          <SectionHeader title="Recently viewed" />
          <ProductRail products={recent} ctx={ctx} />
        </section>
      )}
    </div>
  )
}
