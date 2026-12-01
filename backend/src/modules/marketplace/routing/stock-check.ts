export type StockLine = {
  vendorSku: string
  productTitle: string
  quantity: number
  /** Units physically on hand at the vendor (Medusa stocked_quantity). */
  inStock: number | null
}

export type Shortage = StockLine & { missing: number }

/**
 * Lines the vendor cannot ship from current stock. A line with no inventory
 * record (inStock null) counts as short, so a vendor can never accept goods
 * the system knows nothing about.
 */
export function findShortages(lines: StockLine[]): Shortage[] {
  return lines
    .filter((l) => l.inStock === null || l.inStock < l.quantity)
    .map((l) => ({ ...l, missing: l.quantity - Math.max(0, l.inStock ?? 0) }))
}

export const describeShortages = (shortages: Shortage[]) =>
  shortages
    .map((s) => `${s.vendorSku}: ordered ${s.quantity}, in stock ${s.inStock ?? 0}`)
    .join("; ")
