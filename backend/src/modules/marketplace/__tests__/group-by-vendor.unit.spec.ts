import { groupLinesByVendor, OfferInfo, UnroutableLineError } from "../routing/group-by-vendor"

const offer = (vendor: string, sku: string, ref: number, extra: Partial<OfferInfo> = {}): OfferInfo => ({
  offerId: `offer_${sku}`,
  vendorId: `ven_${vendor}`,
  vendorCode: vendor,
  vendorName: `Vendor ${vendor}`,
  vendorStatus: "active",
  vendorSku: sku,
  referencePrice: ref,
  commissionRate: 0.1,
  offerActive: true,
  ...extra,
})

const offers: Record<string, OfferInfo> = {
  var_gloves: offer("apex", "APX-GLV-100", 12),
  var_paper: offer("apex", "APX-ETP-12", 45),
  var_stool: offer("brightline", "BRT-STL-200", 100),
  var_bottle: offer("cedar", "CDR-BTL-750", 15),
}

const line = (variantId: string, quantity: number, unitPrice: number) => ({
  lineItemId: `li_${variantId}`,
  variantId,
  productTitle: variantId,
  quantity,
  unitPrice,
})

describe("groupLinesByVendor", () => {
  it("creates exactly one suborder per vendor represented in a mixed cart", () => {
    const drafts = groupLinesByVendor(
      [line("var_gloves", 2, 13.2), line("var_stool", 1, 110), line("var_paper", 1, 49.5), line("var_bottle", 4, 16.5)],
      offers
    )

    expect(drafts.map((d) => d.vendorCode)).toEqual(["apex", "brightline", "cedar"])
    expect(drafts.find((d) => d.vendorCode === "apex")!.lines.map((l) => l.vendorSku)).toEqual([
      "APX-GLV-100",
      "APX-ETP-12",
    ])
    expect(drafts.find((d) => d.vendorCode === "brightline")!.totals).toEqual({
      lineTotal: 110,
      vendorPayout: 90,
      marketplaceFee: 20,
    })
  })

  it("suborder totals add up to the cart total", () => {
    const lines = [line("var_gloves", 3, 13.2), line("var_stool", 2, 110), line("var_bottle", 1, 16.5)]
    const drafts = groupLinesByVendor(lines, offers)
    const cartCents = lines.reduce((a, l) => a + Math.round(l.unitPrice * 100) * l.quantity, 0)
    const subCents = drafts.reduce((a, d) => a + Math.round(d.totals.lineTotal * 100), 0)
    const allocCents = drafts.reduce(
      (a, d) => a + Math.round(d.totals.vendorPayout * 100) + Math.round(d.totals.marketplaceFee * 100),
      0
    )
    expect(subCents).toBe(cartCents)
    expect(allocCents).toBe(cartCents)
  })

  it("two variants of one product from the same vendor form one suborder with two lines", () => {
    // Vinyl Exam Gloves: Small and Medium are separate variants with their own offers.
    const variantOffers = {
      var_vinyl_s: offer("apex", "APX-VGL-S", 9),
      var_vinyl_m: offer("apex", "APX-VGL-M", 9),
    }
    const drafts = groupLinesByVendor([line("var_vinyl_s", 1, 9.9), line("var_vinyl_m", 2, 9.9)], variantOffers)

    expect(drafts).toHaveLength(1)
    expect(drafts[0].vendorCode).toBe("apex")
    expect(drafts[0].lines.map((l) => l.vendorSku)).toEqual(["APX-VGL-S", "APX-VGL-M"])
    const medium = drafts[0].lines.find((l) => l.vendorSku === "APX-VGL-M")!
    expect({ lineTotal: medium.lineTotal, vendorPayout: medium.vendorPayout, marketplaceFee: medium.marketplaceFee }).toEqual({
      lineTotal: 19.8,
      vendorPayout: 16.2,
      marketplaceFee: 3.6,
    })
    expect(drafts[0].totals.lineTotal).toBe(29.7)
    const cents = (n: number) => Math.round(n * 100)
    expect(cents(drafts[0].totals.vendorPayout) + cents(drafts[0].totals.marketplaceFee)).toBe(cents(29.7))
  })

  it("a single-vendor cart creates a single suborder", () => {
    expect(groupLinesByVendor([line("var_gloves", 1, 13.2), line("var_paper", 1, 49.5)], offers)).toHaveLength(1)
  })

  it("refuses to split a cart with unmapped, inactive or suspended-vendor lines", () => {
    const withProblems = {
      ...offers,
      var_inactive: offer("apex", "APX-OLD", 5, { offerActive: false }),
      var_suspended: offer("dormant", "DRM-1", 5, { vendorStatus: "suspended" }),
    }
    try {
      groupLinesByVendor(
        [line("var_gloves", 1, 13.2), line("var_unknown", 1, 1), line("var_inactive", 1, 5.5), line("var_suspended", 1, 5.5)],
        withProblems
      )
      fail("expected UnroutableLineError")
    } catch (e) {
      expect(e).toBeInstanceOf(UnroutableLineError)
      expect((e as UnroutableLineError).problems).toHaveLength(3)
    }
  })
})
