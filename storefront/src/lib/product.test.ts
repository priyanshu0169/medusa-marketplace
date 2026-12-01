// Run with `npm test` (node --test; Node strips the TypeScript types).
import assert from "node:assert/strict"
import { describe, it } from "node:test"
import {
  isChoiceSelectable,
  lowestPrice,
  matchVariant,
  MAX_LINE_QUANTITY,
  type OfferInput,
  optionGroups,
  pickVariant,
  type ProductInput,
  representativeVariants,
  sellableVariants,
  type VariantInput,
  variantAvailability,
  variantLabel,
  variantOptionMap,
} from "./product.ts"

const apex = { code: "apex", name: "Apex Clinical Supply" }
const offers = (...entries: Array<[string, { code: string; name: string }]>) =>
  new Map<string, OfferInput>(entries.map(([variant_id, vendor]) => [variant_id, { variant_id, vendor }]))

const variant = (id: string, title: string, extra: Partial<VariantInput> = {}): VariantInput => ({
  id,
  title,
  calculated_price: { calculated_amount: 9.9 },
  manage_inventory: true,
  allow_backorder: false,
  inventory_quantity: 1_000_000,
  ...extra,
})

// Vinyl Exam Gloves as seeded: Small (plenty), Medium (6), Large (sold out).
const small = variant("var_s", "Small", { options: [{ value: "Small", option_id: "opt_size" }] })
const medium = variant("var_m", "Medium", { inventory_quantity: 6, options: [{ value: "Medium", option_id: "opt_size" }] })
const large = variant("var_l", "Large", {
  inventory_quantity: 0,
  calculated_price: { calculated_amount: 11 },
  options: [{ value: "Large", option_id: "opt_size" }],
})
const gloves: ProductInput = {
  options: [{ id: "opt_size", title: "Size", values: [{ value: "Small" }, { value: "Medium" }, { value: "Large" }] }],
  variants: [small, medium, large],
}
const allOffered = offers(["var_s", apex], ["var_m", apex], ["var_l", apex])

describe("sellableVariants", () => {
  it("keeps variants that have an offer and a price, in product order", () => {
    assert.deepEqual(
      sellableVariants(gloves, allOffered).map((s) => [s.variant.id, s.price, s.vendor.code]),
      [["var_s", 9.9, "apex"], ["var_m", 9.9, "apex"], ["var_l", 11, "apex"]]
    )
  })

  it("drops a variant without an offer", () => {
    assert.deepEqual(sellableVariants(gloves, offers(["var_s", apex], ["var_l", apex])).map((s) => s.variant.id), ["var_s", "var_l"])
  })

  it("drops a variant without a price for the region", () => {
    const priceless: ProductInput = { variants: [variant("var_x", "X", { calculated_price: null }), variant("var_y", "Y")] }
    assert.deepEqual(sellableVariants(priceless, offers(["var_x", apex], ["var_y", apex])).map((s) => s.variant.id), ["var_y"])
  })

  it("lists a product whose only sellable variant is the last", () => {
    assert.deepEqual(sellableVariants(gloves, offers(["var_l", apex])).map((s) => s.variant.id), ["var_l"])
  })
})

describe("variantAvailability", () => {
  it("plenty in stock: In stock, capped at 99 without exposing the count", () => {
    assert.deepEqual(variantAvailability(small), { label: "In stock", tone: "ok", buyable: true, maxQuantity: MAX_LINE_QUANTITY })
  })

  it("11 to 99 in stock, no backorders: In stock, capped at the stock", () => {
    assert.deepEqual(variantAvailability(variant("v", "V", { inventory_quantity: 50 })), {
      label: "In stock", tone: "ok", buyable: true, maxQuantity: 50,
    })
  })

  it("low stock: Only N left, capped at N", () => {
    assert.deepEqual(variantAvailability(medium), { label: "Only 6 left", tone: "warn", buyable: true, maxQuantity: 6 })
  })

  it("sold out without backorders: Out of stock, not buyable", () => {
    assert.deepEqual(variantAvailability(large), { label: "Out of stock", tone: "bad", buyable: false, maxQuantity: 0 })
  })

  it("supplier that confirms stock: never blocked or capped at stock", () => {
    assert.deepEqual(variantAvailability(variant("v", "V", { allow_backorder: true, inventory_quantity: 5 })), {
      label: "Only 5 left", tone: "warn", buyable: true, maxQuantity: MAX_LINE_QUANTITY,
    })
    for (const n of [0, -3]) {
      assert.deepEqual(variantAvailability(variant("v", "V", { allow_backorder: true, inventory_quantity: n })), {
        label: "Supplier confirms availability", tone: "info", buyable: true, maxQuantity: MAX_LINE_QUANTITY,
      })
    }
  })

  it("untracked or unknown stock: In stock, capped at 99", () => {
    for (const extra of [{ manage_inventory: false }, { inventory_quantity: null }]) {
      assert.deepEqual(variantAvailability(variant("v", "V", extra)), { label: "In stock", tone: "ok", buyable: true, maxQuantity: 99 })
    }
  })
})

describe("pickVariant", () => {
  const sellable = sellableVariants(gloves, allOffered)

  it("without a request: the first variant that can be bought now", () => {
    const soldOutFirst = sellableVariants({ variants: [large, medium] }, allOffered)
    assert.equal(pickVariant(soldOutFirst)?.selected.variant.id, "var_m")
    assert.equal(pickVariant(sellable)?.notice, null)
  })

  it("everything sold out: the first sellable variant", () => {
    assert.equal(pickVariant(sellableVariants({ variants: [large] }, allOffered))?.selected.variant.id, "var_l")
  })

  it("a sellable requested variant is selected, even when sold out", () => {
    const pick = pickVariant(sellable, "var_l")!
    assert.equal(pick.selected.variant.id, "var_l")
    assert.equal(pick.notice, null)
  })

  it("unknown, foreign or unsellable ids fall back with a notice", () => {
    const withoutMediumOffer = sellableVariants(gloves, offers(["var_s", apex], ["var_l", apex]))
    for (const [list, id] of [[sellable, "variant_doesnotexist"], [sellable, "var_other_product"], [withoutMediumOffer, "var_m"]] as const) {
      const pick = pickVariant(list, id)!
      assert.equal(pick.selected.variant.id, "var_s")
      assert.equal(pick.notice, "That option isn't available. Showing Small instead.")
    }
  })

  it("never repeats the requested value in the notice", () => {
    const pick = pickVariant(sellable, "<script>alert(1)</script>")!
    assert.ok(!pick.notice!.includes("script"))
    assert.ok(!pick.notice!.includes("alert"))
  })

  it("no sellable variants: nothing to show", () => {
    assert.equal(pickVariant([]), null)
  })
})

describe("catalog card", () => {
  const brightline = { code: "brightline", name: "Brightline Equipment Co." }
  const mixed = sellableVariants(
    { variants: [variant("a1", "A", { calculated_price: { calculated_amount: 20 } }), variant("b1", "B", { calculated_price: { calculated_amount: 30 } }), variant("b2", "B2", { calculated_price: { calculated_amount: 25 } })] },
    offers(["a1", apex], ["b1", brightline], ["b2", brightline])
  )

  it("without a filter: all sellable variants, From the lowest price", () => {
    assert.equal(representativeVariants(mixed).length, 3)
    assert.equal(lowestPrice(representativeVariants(mixed)), 20)
  })

  it("with a supplier filter: only that supplier's variants and prices", () => {
    const b = representativeVariants(mixed, "brightline")
    assert.deepEqual(b.map((s) => s.vendor.name), ["Brightline Equipment Co.", "Brightline Equipment Co."])
    assert.equal(lowestPrice(b), 25)
  })
})

describe("variantLabel", () => {
  it("labels real variants and hides the default single variant", () => {
    assert.equal(variantLabel("Medium"), "Medium")
    assert.equal(variantLabel("Standard"), null)
    assert.equal(variantLabel(null), null)
    assert.equal(variantLabel("  "), null)
  })
})

describe("option choices", () => {
  const view = sellableVariants(gloves, offers(["var_s", apex], ["var_l", apex])).map((s) => ({
    id: s.variant.id,
    options: variantOptionMap(s.variant, gloves),
  }))

  it("groups values per option in the variants' order, not Medusa's alphabetical order", () => {
    const alphabetical = { ...gloves, options: [{ id: "opt_size", title: "Size", values: [{ value: "Large" }, { value: "Medium" }, { value: "Small" }] }] }
    assert.deepEqual(optionGroups(alphabetical), [{ title: "Size", values: ["Small", "Medium", "Large"] }])
  })

  it("maps a selection to its variant and disables values with no sellable variant", () => {
    assert.equal(matchVariant(view, { Size: "Large" })?.id, "var_l")
    assert.equal(isChoiceSelectable(view, { Size: "Small" }, "Size", "Large"), true)
    assert.equal(isChoiceSelectable(view, { Size: "Small" }, "Size", "Medium"), false) // no offer
  })

  it("with two options, a value is selectable only with the other current choice", () => {
    const tees = [
      { id: "t1", options: { Size: "S", Color: "Red" } },
      { id: "t2", options: { Size: "M", Color: "Blue" } },
    ]
    assert.equal(isChoiceSelectable(tees, { Size: "S", Color: "Red" }, "Size", "M"), false)
    assert.equal(isChoiceSelectable(tees, { Size: "S", Color: "Red" }, "Color", "Red"), true)
    assert.equal(matchVariant(tees, { Size: "M", Color: "Blue" })?.id, "t2")
  })
})
