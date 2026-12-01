/**
 * Illustrative (demo-only) marketplace pricing model.
 *
 *   buyer price      = reference price × (1 + BUYER_MARKUP_RATE)
 *   vendor payout    = reference price × (1 − vendor commission rate)
 *   marketplace fee  = buyer price − vendor payout
 *
 * With a $100 reference price, 10% markup and 10% commission:
 *   buyer pays $110, vendor is entitled to $90, marketplace gross fee is $20.
 *
 * All arithmetic is done in integer cents so allocations always reconcile
 * exactly to the buyer total. No money is moved anywhere — this only produces
 * numbers for display and for the suborder snapshots.
 */
export const BUYER_MARKUP_RATE = 0.1
export const DEFAULT_COMMISSION_RATE = 0.1

export const toCents = (amount: number) => Math.round(Number(amount) * 100)
export const fromCents = (cents: number) => cents / 100

/** Buyer-facing list price derived from a vendor reference price (used by the seed). */
export function buyerPriceFromReference(
  referencePrice: number,
  markupRate = BUYER_MARKUP_RATE
): number {
  return fromCents(Math.round(toCents(referencePrice) * (1 + markupRate)))
}

export type LineAllocationInput = {
  /** Buyer unit price as calculated by Medusa (server-side), not by the client. */
  unitPrice: number
  referencePrice: number
  quantity: number
  commissionRate: number
}

export type LineAllocation = {
  lineTotal: number
  vendorPayout: number
  marketplaceFee: number
}

export function allocateLine(input: LineAllocationInput): LineAllocation {
  if (!Number.isInteger(input.quantity) || input.quantity <= 0) {
    throw new Error(`Invalid quantity: ${input.quantity}`)
  }
  if (input.commissionRate < 0 || input.commissionRate >= 1) {
    throw new Error(`Invalid commission rate: ${input.commissionRate}`)
  }
  const lineTotalCents = toCents(input.unitPrice) * input.quantity
  const vendorUnitCents = Math.round(
    toCents(input.referencePrice) * (1 - input.commissionRate)
  )
  const vendorPayoutCents = vendorUnitCents * input.quantity
  return {
    lineTotal: fromCents(lineTotalCents),
    vendorPayout: fromCents(vendorPayoutCents),
    marketplaceFee: fromCents(lineTotalCents - vendorPayoutCents),
  }
}

export function sumAllocations(allocations: LineAllocation[]): LineAllocation {
  const cents = allocations.reduce(
    (acc, a) => ({
      lineTotal: acc.lineTotal + toCents(a.lineTotal),
      vendorPayout: acc.vendorPayout + toCents(a.vendorPayout),
      marketplaceFee: acc.marketplaceFee + toCents(a.marketplaceFee),
    }),
    { lineTotal: 0, vendorPayout: 0, marketplaceFee: 0 }
  )
  return {
    lineTotal: fromCents(cents.lineTotal),
    vendorPayout: fromCents(cents.vendorPayout),
    marketplaceFee: fromCents(cents.marketplaceFee),
  }
}
