"use client"

import { Info } from "lucide-react"
import { ReactNode, useState } from "react"
import { cn } from "@/lib/cn"
import { type Availability, isChoiceSelectable, matchVariant, type OptionGroup, variantLabel } from "@/lib/product"
import { AddToCart } from "./add-to-cart"

/** Everything the buy box needs about one sellable variant (no stock counts, no internal prices). */
export type PurchaseVariant = {
  id: string
  title: string | null
  options: Record<string, string>
  priceLabel: string
  vendorName: string
  availability: Availability
}

const TONE: Record<Availability["tone"], string> = {
  ok: "bg-emerald-50 text-emerald-700",
  warn: "bg-amber-50 text-amber-800",
  bad: "bg-red-50 text-red-700",
  info: "bg-sky-50 text-sky-800",
}

/**
 * Variant choices, price, supplier, stock and Add to cart. All variants arrive with the page, so
 * switching is instant; the URL keeps the choice (replaceState: Back doesn't replay each click).
 * `aside` renders next to Add to cart (the wishlist button).
 */
export function ProductPurchase({
  handle,
  productTitle,
  groups,
  variants,
  initialId,
  notice,
  signedIn,
  aside,
}: {
  handle: string
  productTitle: string
  /** Option choices to show; empty for a product with a single variant. */
  groups: OptionGroup[]
  variants: PurchaseVariant[]
  initialId: string
  notice: string | null
  signedIn: boolean
  aside?: ReactNode
}) {
  const [selectedId, setSelectedId] = useState(initialId)
  const [showNotice, setShowNotice] = useState(Boolean(notice))
  const selected = variants.find((v) => v.id === selectedId) ?? variants[0]
  const { availability } = selected

  function choose(title: string, value: string) {
    const next = matchVariant(variants, { ...selected.options, [title]: value }) ?? variants.find((v) => v.options[title] === value)
    if (!next || next.id === selected.id) return
    setSelectedId(next.id)
    setShowNotice(false)
    const url = new URL(window.location.href)
    url.searchParams.set("variant", next.id)
    window.history.replaceState(null, "", `${url.pathname}${url.search}`)
  }

  const label = variantLabel(selected.title)
  return (
    <div className="pdp-buy space-y-5">
      {showNotice && notice && (
        <div className="flex items-start gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900" role="status" data-testid="variant-notice">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden /> {notice}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <span className="text-3xl font-bold tracking-tight text-slate-900" data-testid="product-price">{selected.priceLabel}</span>
        <span className={cn("rounded-full px-2.5 py-1 text-xs font-semibold", TONE[availability.tone])} data-testid="product-stock">{availability.label}</span>
      </div>
      <p className="-mt-3 text-xs text-slate-500">Inclusive of all taxes</p>
      <p className="text-sm text-slate-600" data-testid="product-vendor">Sold by <strong className="text-slate-900">{selected.vendorName}</strong></p>

      {groups.map((group) => (
        <fieldset key={group.title} className="m-0 min-w-0 border-0 p-0">
          <legend className="mb-2 p-0 text-sm text-slate-600">
            {group.title}: <strong className="text-slate-900">{selected.options[group.title] ?? "—"}</strong>
          </legend>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={group.title}>
            {group.values.map((value) => {
              const on = selected.options[group.title] === value
              const selectable = isChoiceSelectable(variants, selected.options, group.title, value)
              return (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  disabled={!selectable}
                  title={selectable ? undefined : "Not available"}
                  onClick={() => choose(group.title, value)}
                  data-testid="variant-choice"
                  className={cn(
                    "min-w-12 rounded-lg border px-3.5 py-2 text-sm font-medium transition",
                    on ? "border-brand bg-brand-50 text-brand-800 ring-1 ring-brand" : "border-slate-300 bg-white text-slate-700 hover:border-slate-400",
                    !selectable && "cursor-not-allowed border-dashed text-slate-400 line-through hover:border-slate-300"
                  )}
                >
                  {value}
                </button>
              )
            })}
          </div>
        </fieldset>
      ))}

      {/* Side by side only when this column is wide enough (quantity + Add to cart + Save need ~24rem), not by viewport:
          on tablets the two-column product layout leaves the purchase column narrower than the screen suggests. */}
      <div className="@container">
        <div className="flex flex-col gap-3 @md:flex-row">
          <div className="min-w-0 flex-1">
            <AddToCart
              key={selected.id}
              size="lg"
              variantId={selected.id}
              title={label ? `${productTitle} · ${label}` : productTitle}
              signedIn={signedIn}
              returnTo={`/products/${handle}?variant=${encodeURIComponent(selected.id)}`}
              maxQuantity={availability.maxQuantity}
              disabled={!availability.buyable}
              disabledLabel={availability.label}
              buyNow
            />
          </div>
          {aside}
        </div>
      </div>
    </div>
  )
}
