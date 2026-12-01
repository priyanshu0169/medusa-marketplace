import { allocateLine, LineAllocation, sumAllocations } from "../pricing"

export type OfferInfo = {
  offerId: string
  vendorId: string
  vendorCode: string
  vendorName: string
  vendorStatus: string
  vendorSku: string
  referencePrice: number
  commissionRate: number
  offerActive: boolean
}

export type OrderLine = {
  lineItemId: string
  variantId: string
  productTitle: string
  quantity: number
  unitPrice: number
}

export type SuborderLineDraft = OrderLine &
  LineAllocation & {
    offerId: string
    vendorSku: string
    referencePrice: number
    commissionRate: number
  }

export type SuborderDraft = {
  vendorId: string
  vendorCode: string
  vendorName: string
  lines: SuborderLineDraft[]
  totals: LineAllocation
}

export class UnroutableLineError extends Error {
  constructor(public readonly problems: string[]) {
    super(`Cart contains items that cannot be routed to a vendor: ${problems.join("; ")}`)
  }
}

/**
 * Validates every line maps to an active offer of an active vendor, then
 * groups lines into one draft suborder per vendor with price/fee snapshots.
 * Throws instead of silently dropping lines, so a parent order can never be
 * split into suborders that don't add up to it.
 */
export function groupLinesByVendor(
  lines: OrderLine[],
  offersByVariantId: Record<string, OfferInfo | undefined>
): SuborderDraft[] {
  const problems: string[] = []
  for (const line of lines) {
    const offer = offersByVariantId[line.variantId]
    if (!offer) {
      problems.push(`"${line.productTitle}" has no vendor offer`)
    } else if (!offer.offerActive) {
      problems.push(`"${line.productTitle}" offer is inactive`)
    } else if (offer.vendorStatus !== "active") {
      problems.push(`"${line.productTitle}" vendor ${offer.vendorName} is ${offer.vendorStatus}`)
    }
  }
  if (problems.length) {
    throw new UnroutableLineError(problems)
  }

  const byVendor = new Map<string, SuborderDraft>()
  for (const line of lines) {
    const offer = offersByVariantId[line.variantId]!
    let draft = byVendor.get(offer.vendorId)
    if (!draft) {
      draft = {
        vendorId: offer.vendorId,
        vendorCode: offer.vendorCode,
        vendorName: offer.vendorName,
        lines: [],
        totals: { lineTotal: 0, vendorPayout: 0, marketplaceFee: 0 },
      }
      byVendor.set(offer.vendorId, draft)
    }
    draft.lines.push({
      ...line,
      ...allocateLine({
        unitPrice: line.unitPrice,
        referencePrice: offer.referencePrice,
        quantity: line.quantity,
        commissionRate: offer.commissionRate,
      }),
      offerId: offer.offerId,
      vendorSku: offer.vendorSku,
      referencePrice: offer.referencePrice,
      commissionRate: offer.commissionRate,
    })
  }

  const drafts = [...byVendor.values()]
  for (const draft of drafts) {
    draft.totals = sumAllocations(draft.lines)
  }
  return drafts.sort((a, b) => a.vendorCode.localeCompare(b.vendorCode))
}
