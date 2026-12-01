import { ChevronRight, Package } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { ButtonLink } from "@/components/ui/button"
import { Badge, EmptyState } from "@/components/ui/primitives"
import { authHeaders, getContext, getSdk, money } from "@/lib/medusa"
import { OrderSummary, orderStatus, packageStatus, toneBadge } from "@/lib/order-status"

export const metadata: Metadata = { title: "My orders" }

export default async function OrdersPage() {
  const { token } = await getContext()
  if (!token) {
    return (
      <EmptyState icon={<Package />} title="Your orders" action={<ButtonLink href="/login?returnTo=/orders">Sign in</ButtonLink>}>
        Sign in to see your orders and track every package.
      </EmptyState>
    )
  }
  const sdk = await getSdk()
  const { orders } = await sdk.client.fetch<{ orders: OrderSummary[] }>("/store/marketplace/orders", { headers: await authHeaders() })

  if (!orders.length) {
    return (
      <EmptyState icon={<Package />} title="No orders yet" action={<ButtonLink href="/search">Start shopping</ButtonLink>}>
        When you place an order, you can track it here.
      </EmptyState>
    )
  }

  return (
    <div className="space-y-5">
      <div className="flex items-baseline justify-between gap-2">
        <h1 className="text-2xl font-bold sm:text-3xl">My orders</h1>
        <span className="text-sm text-slate-500">{orders.length} order{orders.length === 1 ? "" : "s"}</span>
      </div>
      <ul className="space-y-3" data-testid="order-history">
        {orders.map((o) => {
          const st = orderStatus(o.routing_status)
          const confirmed = o.suborders.filter((s) => s.status === "accepted").length
          return (
            <li key={o.order_id}>
              <Link href={`/orders/${o.order_id}`} className="group block rounded-2xl border border-slate-200 bg-white p-4 shadow-card transition hover:border-brand-200 hover:shadow-lift sm:p-5" data-testid="order-card">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <span className="flex size-10 items-center justify-center rounded-xl bg-brand-50 text-brand" aria-hidden><Package className="size-5" /></span>
                  <div className="min-w-0 flex-1">
                    <strong className="block">Order #{o.display_id}</strong>
                    <span className="text-xs text-slate-500">
                      {new Date(o.created_at).toLocaleDateString("en-IN", { dateStyle: "medium" })} · {confirmed} of {o.suborders.length} package{o.suborders.length === 1 ? "" : "s"} confirmed
                    </span>
                  </div>
                  <Badge tone={toneBadge(st.tone)}>{st.label}</Badge>
                  <strong className="w-28 text-right">{money(o.buyer_total, o.currency_code)}</strong>
                  <ChevronRight className="size-5 text-slate-400 transition group-hover:translate-x-0.5" aria-hidden />
                </div>
                <ul className="mt-3 flex flex-wrap gap-2 pl-14">
                  {o.suborders.map((s) => {
                    const ps = packageStatus(s.status)
                    return (
                      <li key={s.reference} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600">
                        {s.vendor_name} · <span className="font-medium">{ps.label}</span>
                      </li>
                    )
                  })}
                </ul>
              </Link>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
