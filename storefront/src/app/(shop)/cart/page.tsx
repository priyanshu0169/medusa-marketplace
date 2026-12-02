import { ArrowLeft, Check, Lock, ShoppingCart, Store } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { CartLineControls } from "@/components/cart-line-controls"
import { AddressForm } from "@/components/checkout-form"
import { PaymentStep } from "@/components/payment-step"
import { ButtonLink } from "@/components/ui/button"
import { EmptyState, Field, inputClass } from "@/components/ui/primitives"
import { imageSources } from "@/lib/media"
import { cn } from "@/lib/cn"
import { demoAddress } from "@/lib/demo-buyers"
import { INDIAN_STATES } from "@/lib/india"
import { authHeaders, getBusinessVerification, getContext, getSdk, money } from "@/lib/medusa"
import { variantLabel } from "@/lib/product"

export const metadata: Metadata = { title: "Cart" }

// Only the routing problems are used here; vendor and fee details stay in the admin.
type Allocation = { problems: string[] }
type Offer = { variant_id: string; vendor: { code: string; name: string } }

function EmptyCart({ signedIn }: { signedIn: boolean }) {
  return signedIn ? (
    <EmptyState
      icon={<ShoppingCart />}
      title="Your cart is empty"
      action={
        <div className="flex flex-wrap justify-center gap-2">
          <ButtonLink href="/search">Start shopping</ButtonLink>
          <ButtonLink href="/wishlist" variant="secondary">View wishlist</ButtonLink>
          <ButtonLink href="/orders" variant="secondary">View my orders</ButtonLink>
        </div>
      }
    >
      Browse the catalog and add what you need. Orders you&apos;ve placed are under My orders.
    </EmptyState>
  ) : (
    <EmptyState
      icon={<ShoppingCart />}
      title="Your cart is empty"
      action={
        <div className="flex flex-wrap justify-center gap-2">
          <ButtonLink href="/login?returnTo=/cart">Sign in</ButtonLink>
          <ButtonLink href="/register?returnTo=/cart" variant="secondary">Create account</ButtonLink>
        </div>
      }
    >
      Sign in to see your cart and check out.
    </EmptyState>
  )
}

type SavedAddress = {
  first_name?: string | null
  last_name?: string | null
  company?: string | null
  address_1?: string | null
  city?: string | null
  province?: string | null
  postal_code?: string | null
  is_default_shipping?: boolean
}

export default async function CartPage({ searchParams }: { searchParams: Promise<{ error?: string; step?: string }> }) {
  const { error, step } = await searchParams
  const { cartId, token, customer, channel, config, region } = await getContext()
  const DEMO_ADDRESS = demoAddress(region?.countries?.[0]?.iso_2)

  if (!token || !customer) return <EmptyCart signedIn={false} />
  if (!cartId) return <EmptyCart signedIn />

  const sdk = await getSdk()
  const headers = await authHeaders()
  const [{ cart }, allocation, verification, { offers }, saved] = await Promise.all([
    sdk.store.cart.retrieve(
      cartId,
      { fields: "+items.total,+items.variant_title,+items.thumbnail,+items.product_handle,+items.product_id,+item_total,+total,+shipping_total,+tax_total,*shipping_address" },
      headers
    ),
    sdk.client.fetch<Allocation>(`/store/marketplace/carts/${cartId}/allocation`, { headers }),
    channel.code === "business" ? getBusinessVerification() : Promise.resolve(null),
    sdk.client.fetch<{ offers: Offer[] }>("/store/marketplace/offers"),
    sdk.store.customer
      .retrieve({ fields: "*addresses" }, headers)
      .then(({ customer: c }) => ((c.addresses ?? []) as SavedAddress[]).find((a) => a.is_default_shipping) ?? (c.addresses?.[0] as SavedAddress | undefined) ?? null)
      .catch(() => null),
  ])
  // The backend refuses Business-channel checkout until the customer is a verified business.
  const verificationNeeded = channel.code === "business" && !verification?.verified
  const currency = cart.currency_code
  const items = cart.items ?? []
  if (!items.length || cart.completed_at) return <EmptyCart signedIn />
  const itemCount = items.reduce((n, i) => n + i.quantity, 0)
  const address = cart.shipping_address
  const prefill: SavedAddress = address?.address_1 ? address : saved ?? {}
  const onPaymentStep = step === "payment" && !!address?.address_1
  const blocked = allocation.problems.length > 0

  // Lines grouped by seller (the offer of the line's variant); each seller ships its own part of the order.
  const vendorByVariant = new Map(offers.map((o) => [o.variant_id, o.vendor]))
  const groups = new Map<string, { name: string; code: string | null; lines: typeof items }>()
  for (const l of items) {
    const v = l.variant_id ? vendorByVariant.get(l.variant_id) : undefined
    const key = v?.code ?? "_"
    if (!groups.has(key)) groups.set(key, { name: v?.name ?? "NexaMart", code: v?.code ?? null, lines: [] })
    groups.get(key)!.lines.push(l)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-2xl font-bold sm:text-3xl">Shopping cart</h1>
        <span className="text-sm text-slate-500">
          {itemCount} item{itemCount === 1 ? "" : "s"} from {groups.size} seller{groups.size === 1 ? "" : "s"}
        </span>
      </div>
      {error && <div className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">We couldn&apos;t place your order: {error}</div>}
      {blocked && (
        <div className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">Some items are no longer available. Remove them to continue.</div>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_400px]">
        <section className="space-y-4" data-testid="cart-items" aria-label="Items in your cart">
          {[...groups.values()].map((g) => (
            <div key={g.code ?? "_"} className="overflow-hidden rounded-2xl border border-slate-200 bg-white" data-testid="cart-group">
              <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-slate-50 px-4 py-3 text-sm">
                <span className="flex items-center gap-2 text-slate-600">
                  <Store className="size-4 text-slate-400" aria-hidden /> Sold by{" "}
                  {g.code ? (
                    <Link href={`/vendors/${g.code}`} className="font-semibold text-slate-900 hover:text-brand" data-testid="cart-group-seller">{g.name}</Link>
                  ) : (
                    <strong className="text-slate-900" data-testid="cart-group-seller">{g.name}</strong>
                  )}
                </span>
                <span className="text-xs text-emerald-700">Free delivery</span>
              </div>
              <ul className="divide-y divide-slate-100">
                {g.lines.map((l) => {
                  const variant = variantLabel(l.variant_title)
                  const name = variant ? `${l.product_title} · ${variant}` : (l.product_title ?? "item")
                  const href = l.product_handle ? `/products/${l.product_handle}${l.variant_id ? `?variant=${l.variant_id}` : ""}` : null
                  return (
                    <li key={l.id} className="flex gap-4 p-4" data-testid="cart-line">
                      <div className="size-20 shrink-0 overflow-hidden rounded-xl bg-slate-100 sm:size-24">
                        {l.thumbnail ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img {...imageSources(l.thumbnail, "small")} alt="" width={96} height={96} loading="lazy" decoding="async" className="size-full object-cover" />
                        ) : (
                          <span className="flex size-full items-center justify-center text-lg font-bold text-slate-400" aria-hidden>
                            {(l.product_title ?? "").split(/\s+/).slice(0, 2).map((w) => w[0]).join("")}
                          </span>
                        )}
                      </div>
                      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            {href ? (
                              <Link href={href} className="line-clamp-2 text-sm font-medium text-slate-900 hover:text-brand">{l.product_title}</Link>
                            ) : (
                              <span className="text-sm font-medium">{l.product_title}</span>
                            )}
                            {variant && <span className="block text-xs text-slate-500" data-testid="line-variant">{variant}</span>}
                          </div>
                          <strong className="shrink-0 text-sm">{money(l.total ?? l.unit_price * l.quantity, currency)}</strong>
                        </div>
                        <span className="text-xs text-slate-500">{money(l.unit_price, currency)} each</span>
                        <div className="mt-auto pt-1">
                          <CartLineControls lineId={l.id} quantity={l.quantity} title={name} productId={l.product_id} />
                        </div>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
          <Link href="/search" className="inline-flex items-center gap-1.5 text-sm font-medium text-brand hover:underline">
            <ArrowLeft className="size-4" aria-hidden /> Continue shopping
          </Link>
        </section>

        <aside id="checkout" className="scroll-mt-32 space-y-5 rounded-2xl border border-slate-200 bg-white p-5 lg:sticky lg:top-32">
          <h2 className="text-lg font-semibold">Order summary</h2>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between"><dt className="text-slate-600">Subtotal ({itemCount} items)</dt><dd>{money(cart.item_total, currency)}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-600">Delivery</dt><dd className="font-medium text-emerald-700">{cart.shipping_total ? money(cart.shipping_total, currency) : "Free"}</dd></div>
            <div className="flex justify-between"><dt className="text-slate-600">Tax (included)</dt><dd>{money(cart.tax_total, currency)}</dd></div>
            <div className="flex justify-between border-t border-slate-200 pt-3 text-base font-semibold"><dt>Total</dt><dd data-testid="cart-total">{money(cart.total, currency)}</dd></div>
          </dl>

          <ol className="flex items-center gap-2 text-xs font-medium" aria-label="Checkout steps">
            <li className={cn("flex items-center gap-1.5", onPaymentStep ? "text-emerald-700" : "text-brand")}>
              <span className={cn("flex size-5 items-center justify-center rounded-full text-[11px] text-white", onPaymentStep ? "bg-emerald-600" : "bg-brand")}>{onPaymentStep ? <Check className="size-3" /> : "1"}</span> Shipping
            </li>
            <li className="h-px flex-1 bg-slate-200" aria-hidden />
            <li className={cn("flex items-center gap-1.5", onPaymentStep ? "text-brand" : "text-slate-400")}>
              <span className={cn("flex size-5 items-center justify-center rounded-full text-[11px]", onPaymentStep ? "bg-brand text-white" : "bg-slate-200 text-slate-500")}>2</span> Payment
            </li>
          </ol>

          {!onPaymentStep ? (
            <AddressForm>
              <div className="grid grid-cols-2 gap-3">
                <Field label="First name"><input className={inputClass} name="first_name" defaultValue={prefill.first_name ?? customer.first_name ?? ""} required autoComplete="given-name" /></Field>
                <Field label="Last name"><input className={inputClass} name="last_name" defaultValue={prefill.last_name ?? customer.last_name ?? ""} required autoComplete="family-name" /></Field>
                <Field label="Company (optional)" className="col-span-2"><input className={inputClass} name="company" defaultValue={prefill.company ?? customer.company_name ?? ""} autoComplete="organization" /></Field>
                <Field label="Address" className="col-span-2"><input className={inputClass} name="address_1" defaultValue={prefill.address_1 ?? DEMO_ADDRESS.address_1} required autoComplete="address-line1" /></Field>
                <Field label="City"><input className={inputClass} name="city" defaultValue={prefill.city ?? DEMO_ADDRESS.city} required autoComplete="address-level2" /></Field>
                <Field label="State">
                  {DEMO_ADDRESS.country_code === "in" ? (
                    <select className={inputClass} name="province" defaultValue={prefill.province ?? DEMO_ADDRESS.province} required autoComplete="address-level1">
                      {INDIAN_STATES.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}
                    </select>
                  ) : (
                    <input className={inputClass} name="province" defaultValue={prefill.province ?? DEMO_ADDRESS.province} required autoComplete="address-level1" />
                  )}
                </Field>
                <Field label={DEMO_ADDRESS.postalLabel}><input className={inputClass} name="postal_code" defaultValue={prefill.postal_code ?? DEMO_ADDRESS.postal_code} required autoComplete="postal-code" inputMode="numeric" /></Field>
                <Field label="Country"><input className={inputClass} value={DEMO_ADDRESS.country} disabled /></Field>
              </div>
              {saved && !address?.address_1 && <p className="text-xs text-slate-500">Prefilled from your default address. <Link href="/account/addresses" className="text-brand hover:underline">Manage addresses</Link></p>}
            </AddressForm>
          ) : (
            <>
              <div className="flex items-start justify-between gap-3 rounded-xl bg-slate-50 p-3 text-sm" data-testid="ship-to">
                <div>
                  <span className="text-xs text-slate-500">Ship to</span>
                  <p>
                    {[address!.first_name, address!.last_name].filter(Boolean).join(" ")}
                    {address!.company ? `, ${address!.company}` : ""}
                    <br />
                    {address!.address_1}, {address!.city} {address!.province} {address!.postal_code}
                  </p>
                </div>
                <Link href="/cart" className="text-sm font-medium text-brand hover:underline">Change</Link>
              </div>
              <h3 className="text-sm font-semibold">Payment method</h3>
              <PaymentStep
                amount={Number(cart.total)}
                currency={currency}
                cartId={cart.id}
                // PayPal needs the public client id here and server-side verification in the backend.
                paypalClientId={(config.payments?.paypal && process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID) || undefined}
                invoiceAllowed={channel.code === "business" && !verificationNeeded}
                verificationNeeded={verificationNeeded}
                codAllowed={Boolean(config.payments?.cod)}
                disabled={blocked}
              />
            </>
          )}
          <p className="flex items-center gap-1.5 text-xs text-slate-500"><Lock className="size-3.5" aria-hidden /> Order confirmation goes to {customer.email}</p>
        </aside>
      </div>
    </div>
  )
}
