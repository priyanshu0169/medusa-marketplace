/*
 * Product rules shared by the catalog and the product page: which variants can be sold,
 * how stock is shown, which variant is selected, and how variants are labelled on lines.
 *
 * Framework-free on purpose (type-only shapes, no path aliases, no SDK or React values) so
 * `node --test` can run src/lib/product.test.ts against it directly.
 */

export const LOW_STOCK_THRESHOLD = 10
export const MAX_LINE_QUANTITY = 99
/** The title the seed and the vendor CSV give a product's only variant. */
export const DEFAULT_VARIANT_TITLE = "Standard"

export type VariantOptionValue = { value: string; option_id?: string | null; option?: { title?: string | null } | null }

/** The Store API fields this module reads (a subset of StoreProductVariant). */
export type VariantInput = {
  id: string
  title?: string | null
  options?: VariantOptionValue[] | null
  calculated_price?: { calculated_amount?: number | null } | null
  manage_inventory?: boolean | null
  allow_backorder?: boolean | null
  inventory_quantity?: number | null
}

export type ProductInput = {
  variants?: VariantInput[] | null
  options?: Array<{ id: string; title: string; values?: Array<{ value: string }> | null }> | null
}

export type OfferInput = { variant_id: string; vendor: { code: string; name: string } }

export type SellableVariant = { variant: VariantInput; price: number; vendor: { code: string; name: string } }

export type Availability = {
  label: string
  tone: "ok" | "warn" | "bad" | "info"
  buyable: boolean
  /** Highest quantity the page offers. Never the raw stock above MAX_LINE_QUANTITY. */
  maxQuantity: number
}

/** Sellable = an active offer from an active vendor (the offers endpoint lists only those) and a price. */
export function sellableVariants(product: ProductInput, offerByVariant: Map<string, OfferInput>): SellableVariant[] {
  const result: SellableVariant[] = []
  for (const variant of product.variants ?? []) {
    const offer = offerByVariant.get(variant.id)
    const price = variant.calculated_price?.calculated_amount
    if (offer && typeof price === "number") {
      result.push({ variant, price, vendor: { code: offer.vendor.code, name: offer.vendor.name } })
    }
  }
  return result
}

export function variantAvailability(v: VariantInput): Availability {
  const backorder = v.allow_backorder === true
  const available = v.inventory_quantity
  // Untracked stock, or a channel without a stock location: Medusa decides at add time.
  if (v.manage_inventory === false || typeof available !== "number") {
    return { label: "In stock", tone: "ok", buyable: true, maxQuantity: MAX_LINE_QUANTITY }
  }
  if (available <= 0) {
    return backorder
      ? { label: "Supplier confirms availability", tone: "info", buyable: true, maxQuantity: MAX_LINE_QUANTITY }
      : { label: "Out of stock", tone: "bad", buyable: false, maxQuantity: 0 }
  }
  const low = available <= LOW_STOCK_THRESHOLD
  return {
    label: low ? `Only ${available} left` : "In stock",
    tone: low ? "warn" : "ok",
    buyable: true,
    // Suppliers that accept backorders confirm stock themselves, so they aren't capped at it.
    maxQuantity: backorder ? MAX_LINE_QUANTITY : Math.min(available, MAX_LINE_QUANTITY),
  }
}

/**
 * The variant to show first: the requested one if it is sellable, otherwise the first one that
 * can be bought now, otherwise the first sellable one. The notice names only Medusa's title for
 * the chosen variant and never repeats the requested value.
 */
export function pickVariant(
  sellable: SellableVariant[],
  requestedId?: string | null
): { selected: SellableVariant; notice: string | null } | null {
  if (!sellable.length) {
    return null
  }
  const fallback = sellable.find((s) => variantAvailability(s.variant).buyable) ?? sellable[0]
  if (!requestedId) {
    return { selected: fallback, notice: null }
  }
  const requested = sellable.find((s) => s.variant.id === requestedId)
  if (requested) {
    return { selected: requested, notice: null }
  }
  return {
    selected: fallback,
    notice: `That option isn't available. Showing ${fallback.variant.title || "the default option"} instead.`,
  }
}

/** The variants a catalog card is based on: all sellable ones, or the filtered supplier's only. */
export function representativeVariants(sellable: SellableVariant[], vendorCode?: string | null): SellableVariant[] {
  return vendorCode ? sellable.filter((s) => s.vendor.code === vendorCode) : sellable
}

export const lowestPrice = (variants: SellableVariant[]) => Math.min(...variants.map((s) => s.price))

/** Label after the product title on cart and order lines; nothing for the default single variant. */
export function variantLabel(title: string | null | undefined): string | null {
  const t = title?.trim()
  return t && t !== DEFAULT_VARIANT_TITLE ? t : null
}

// ---------- option choices on the product page ----------

export type OptionGroup = { title: string; values: string[] }

/**
 * One group per product option. Medusa returns option values alphabetically, so values are
 * ordered by the variants' order (Small, Medium, Large); values no variant uses come last.
 */
export function optionGroups(product: ProductInput): OptionGroup[] {
  return (product.options ?? []).map((o) => {
    const byVariant = (product.variants ?? []).map((v) => variantOptionMap(v, product)[o.title]).filter(Boolean)
    return { title: o.title, values: [...new Set([...byVariant, ...(o.values ?? []).map((v) => v.value)])] }
  })
}

/** A variant's option values keyed by option title. */
export function variantOptionMap(v: VariantInput, product: ProductInput): Record<string, string> {
  const titleById = new Map((product.options ?? []).map((o) => [o.id, o.title]))
  const map: Record<string, string> = {}
  for (const ov of v.options ?? []) {
    const title = ov.option?.title ?? (ov.option_id ? titleById.get(ov.option_id) : undefined)
    if (title) map[title] = ov.value
  }
  return map
}

type HasOptions = { options: Record<string, string> }

/** The variant whose option values all match the selection. */
export function matchVariant<T extends HasOptions>(variants: T[], selection: Record<string, string>): T | undefined {
  const titles = Object.keys(selection)
  return variants.find((v) => titles.every((t) => v.options[t] === selection[t]))
}

/** A choice is selectable when some sellable variant has it together with the other current choices. */
export function isChoiceSelectable<T extends HasOptions>(
  variants: T[],
  selection: Record<string, string>,
  title: string,
  value: string
): boolean {
  return variants.some(
    (v) => v.options[title] === value && Object.entries(selection).every(([t, val]) => t === title || v.options[t] === val)
  )
}
