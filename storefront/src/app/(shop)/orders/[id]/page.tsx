import { FetchError } from "@medusajs/js-sdk"
import { ArrowLeft, Banknote, CheckCircle2, Circle, CircleDot, CreditCard, FileText, Loader2, Package, XCircle } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { AutoRefresh } from "@/components/auto-refresh"
import { ButtonLink } from "@/components/ui/button"
import { Badge } from "@/components/ui/primitives"
import { cn } from "@/lib/cn"
import { authHeaders, getContext, getSdk, money } from "@/lib/medusa"
import { orderStatus, packageStatus, toneBadge } from "@/lib/order-status"
import { variantLabel } from "@/lib/product"
import { trackingSteps } from "@/lib/tracking"

export const metadata: Metadata = { title: "Order details" }

type OrderView = {
  order: {
    id: string; display_id: number; email: string; created_at: string; currency_code: string
    item_total: number; shipping_total: number; tax_total: number; total: number
    payment: {
      method: "paypal" | "invoice" | "cod" | null
      paypal: { order_id: string | null; capture_id: string | null; payer_email: string | null } | null
    }
  }
  marketplace: { routing_status: string } | null
  suborders: Array<{
    id: string
    reference: string
    status: string
    status_message: string | null
    external_order_id: string | null
    updated_at?: string | null
    subtotal: number
    vendor: { name: string; code?: string }
    items: Array<{
      product_title: string
      variant_title: string | null
      vendor_sku: string
      quantity: number
      unit_price: number
      line_total: number
    }>
  }>
}

/**
 * The backend answers 404 both for unknown ids and for other customers' orders, so both
 * show the same not-found page. Any other failure goes to the shop error boundary.
 */
async function loadOrder(id: string): Promise<OrderView> {
  const sdk = await getSdk()
  try {
    return await sdk.client.fetch<OrderView>(`/store/marketplace/orders/${encodeURIComponent(id)}`, {
      headers: await authHeaders(),
    })
  } catch (e) {
    if (e instanceof FetchError && e.status === 404) notFound()
    throw e
  }
}

const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })

export default async function OrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ placed?: string }>
}) {
  const { id } = await params
  const { placed } = await searchParams
  const { token, customer } = await getContext()
  if (!token) redirect(`/login?returnTo=${encodeURIComponent(`/orders/${id}`)}`)
  const view = await loadOrder(id)
  const c = view.order.currency_code
  const overall = orderStatus(view.marketplace?.routing_status)
  const undecided = view.suborders.some((s) => s.status === "pending" || s.status === "needs_review")
  const confirmed = view.suborders.filter((s) => s.status === "accepted").length
  const pay = view.order.payment
  // The confirmation banner carries the page's h1 right after checkout.
  const Heading = placed ? "h2" : "h1"

  return (
    <div className="space-y-6">
      <AutoRefresh active={undecided} />
      {placed && (
        <section className="flex items-start gap-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-5" data-testid="order-placed">
          <CheckCircle2 className="size-8 shrink-0 text-emerald-600" aria-hidden />
          <div>
            <h1 className="text-lg font-semibold text-emerald-900">Thank you{customer?.first_name ? `, ${customer.first_name}` : ""}! Your order is placed.</h1>
            <p className="mt-1 text-sm text-emerald-900/80">
              We&apos;ve sent the confirmation to <strong>{view.order.email}</strong>. Your items ship in {view.suborders.length} package
              {view.suborders.length === 1 ? "" : "s"}, straight from each seller.
            </p>
          </div>
        </section>
      )}

      <div>
        <Link href="/orders" className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-brand"><ArrowLeft className="size-4" aria-hidden /> All orders</Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <Heading className="text-2xl font-bold sm:text-3xl" data-testid="parent-order">Order #{view.order.display_id}</Heading>
          <Badge tone={toneBadge(overall.tone)}>{overall.label}</Badge>
        </div>
        <p className="mt-1 text-sm text-slate-500">Placed {when(view.order.created_at)}</p>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <strong>{confirmed} of {view.suborders.length} packages confirmed</strong>
              {undecided && <span className="flex items-center gap-1.5 text-xs text-slate-500"><Loader2 className="size-3.5 animate-spin" aria-hidden /> Updating automatically</span>}
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100" aria-hidden>
              <span className="block h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${(confirmed / Math.max(1, view.suborders.length)) * 100}%` }} />
            </div>
          </div>

          {view.suborders.map((s, i) => {
            const st = packageStatus(s.status)
            const steps = trackingSteps({
              status: s.status,
              placedAt: view.order.created_at,
              decidedAt: s.status === "accepted" || s.status === "rejected" ? s.updated_at ?? null : null,
              message: s.status_message?.replace(/^Rejected by the vendor:\s*/, "") ?? null,
            })
            return (
              <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white" key={s.id} data-testid="suborder">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50 px-4 py-3">
                  <div className="flex items-center gap-3">
                    <span className="flex size-9 items-center justify-center rounded-lg bg-white text-brand shadow-card" aria-hidden><Package className="size-4" /></span>
                    <div>
                      <h3 className="text-sm font-semibold">Package {i + 1} of {view.suborders.length}</h3>
                      <span className="text-xs text-slate-500">Sold and shipped by {s.vendor.code ? <Link href={`/vendors/${s.vendor.code}`} className="font-medium text-slate-700 hover:text-brand">{s.vendor.name}</Link> : s.vendor.name}</span>
                    </div>
                  </div>
                  <Badge tone={toneBadge(st.tone)} data-testid="suborder-status">{st.label}</Badge>
                </div>

                <ol className="grid gap-0 px-4 py-4 sm:grid-cols-4" aria-label={`Tracking for package ${i + 1}`} data-testid="tracking">
                  {steps.map((step, j) => {
                    const Icon = step.state === "done" ? CheckCircle2 : step.state === "cancelled" ? XCircle : step.state === "current" ? CircleDot : Circle
                    return (
                      <li key={step.key} className="relative flex gap-3 pb-4 sm:flex-col sm:gap-2 sm:pb-0 sm:pr-3" data-testid="tracking-step" data-state={step.state}>
                        {j < steps.length - 1 && (
                          <span aria-hidden className={cn("absolute left-[11px] top-7 h-[calc(100%-1.5rem)] w-0.5 sm:left-7 sm:top-[11px] sm:h-0.5 sm:w-[calc(100%-2rem)]", step.state === "done" ? "bg-emerald-400" : "bg-slate-200")} />
                        )}
                        <Icon className={cn("relative size-6 shrink-0 bg-white", step.state === "done" ? "text-emerald-600" : step.state === "cancelled" ? "text-red-600" : step.state === "current" ? "text-brand" : "text-slate-300")} aria-hidden />
                        <div className="text-sm">
                          <span className={cn("block font-medium", step.state === "upcoming" ? "text-slate-400" : "text-slate-900")}>{step.label}</span>
                          <span className="block text-xs text-slate-500">
                            {step.at ? when(step.at) : step.state === "upcoming" || (step.state === "current" && step.key === "shipped") ? "Upcoming" : step.note ?? ""}
                          </span>
                          {step.state === "cancelled" && step.note && <span className="block text-xs text-red-700">Reason: {step.note}</span>}
                        </div>
                      </li>
                    )
                  })}
                </ol>

                {s.status === "rejected" && <p className="mx-4 mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">These items won&apos;t ship{pay.method === "cod" ? " and you won't pay for them" : ""}.</p>}
                {s.status === "needs_review" && <p className="mx-4 mb-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">The seller hasn&apos;t confirmed yet. We&apos;ll update this order as soon as they do.</p>}

                <ul className="divide-y divide-slate-100 border-t border-slate-100">
                  {s.items.map((item) => (
                    <li key={item.vendor_sku} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                      <span data-testid="order-item" className="min-w-0 flex-1">
                        {item.product_title}
                        {variantLabel(item.variant_title) && <span className="text-slate-500"> · {variantLabel(item.variant_title)}</span>}
                      </span>
                      <span className="text-slate-500">{item.quantity} × {money(item.unit_price, c)}</span>
                      <strong className="w-28 text-right">{money(item.line_total, c)}</strong>
                    </li>
                  ))}
                </ul>
                <div className="border-t border-slate-100 px-4 py-2.5 text-xs text-slate-500">
                  Seller reference <span className="font-mono" data-testid="external-id">{s.external_order_id ?? "pending"}</span>
                </div>
              </section>
            )
          })}
        </div>

        <aside className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 lg:sticky lg:top-32">
          <h3 className="text-lg font-semibold">Summary</h3>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between"><dt className="text-slate-600">Subtotal</dt><dd>{money(view.order.item_total, c)}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-600">Delivery</dt><dd className="text-emerald-700">{view.order.shipping_total ? money(view.order.shipping_total, c) : "Free"}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-600">Tax (included)</dt><dd>{money(view.order.tax_total, c)}</dd></div>
            <div className="flex justify-between border-t border-slate-200 pt-3 text-base font-semibold"><dt>Total</dt><dd data-testid="order-total">{money(view.order.total, c)}</dd></div>
          </dl>
          <div className="flex gap-3 rounded-xl bg-slate-50 p-3 text-sm" data-testid="payment-method">
            {pay.method === "paypal" ? (
              <>
                <CreditCard className="size-5 shrink-0 text-brand" aria-hidden />
                <div>
                  <strong className="block">Paid with PayPal (sandbox)</strong>
                  <span className="text-xs text-slate-600">
                    {pay.paypal?.payer_email && <>{pay.paypal.payer_email} · </>}Transaction <span className="font-mono">{pay.paypal?.capture_id ?? pay.paypal?.order_id}</span>
                  </span>
                </div>
              </>
            ) : pay.method === "cod" ? (
              <>
                <Banknote className="size-5 shrink-0 text-brand" aria-hidden />
                <div>
                  <strong className="block">Cash on delivery</strong>
                  <span className="text-xs text-slate-600">Pay the courier when the order arrives. Nothing has been charged.</span>
                </div>
              </>
            ) : (
              <>
                <FileText className="size-5 shrink-0 text-brand" aria-hidden />
                <div>
                  <strong className="block">Pay by invoice</strong>
                  <span className="text-xs text-slate-600">Net 30. An invoice follows by email (demo: nothing is sent).</span>
                </div>
              </>
            )}
          </div>
          <div className="grid gap-2">
            <ButtonLink href="/search">Continue shopping</ButtonLink>
            <ButtonLink href="/orders" variant="secondary">View all orders</ButtonLink>
          </div>
        </aside>
      </div>
    </div>
  )
}
