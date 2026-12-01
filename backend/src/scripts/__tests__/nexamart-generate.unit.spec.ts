import { categoryChain, effectiveAttributes, validateAttributeValues } from "../../modules/catalog-ext/rules/attributes"
import { validateGstin } from "../../modules/marketplace/gstin"
import { INACTIVE_BRANDS, SEED_BRANDS } from "../nexamart/data/catalog"
import { SEED_VENDORS } from "../nexamart/data/vendors"
import { categoriesInOrder, generateCustomers, generateProducts, retailPrice, SIZES } from "../nexamart/generate"

const categories = categoriesInOrder()
const byId = new Map(categories.map((c) => [c.node.handle, { id: c.node.handle, parent_category_id: c.parent }]))
const definitions = categories.flatMap((c) =>
  (c.node.attrs ?? []).map((a, sort) => ({
    id: `${c.node.handle}:${a.key}`,
    category_id: c.node.handle,
    key: a.key,
    label: a.label,
    type: a.type,
    options: a.options ?? null,
    is_required: Boolean(a.required),
    sort,
  }))
)

describe("NexaMart dataset", () => {
  const full = generateProducts("full")
  const small = generateProducts("small")

  it("is deterministic", () => {
    expect(generateProducts("full")).toEqual(full)
    expect(generateCustomers("small")).toEqual(generateCustomers("small"))
  })

  it("has the documented shape: 15 vendors, 40+ categories in three levels, 60 brands, 250+ products", () => {
    expect(SEED_VENDORS).toHaveLength(15)
    expect(SEED_VENDORS.map((v) => v.status).sort()).toEqual([
      ...Array(10).fill("active"), ...Array(2).fill("onboarding"), "rejected", ...Array(2).fill("suspended"),
    ].sort())
    expect(categories.length).toBeGreaterThanOrEqual(40)
    expect(Math.max(...categories.map((c) => categoryChain(c.node.handle, byId).length))).toBe(3)
    expect(new Set(SEED_BRANDS.map((b) => b.slug)).size).toBe(60)
    expect(full.length).toBe(SIZES.full.products)
    expect(full.length).toBeGreaterThanOrEqual(250)
    expect(small.length).toBe(SIZES.small.products)
    expect(new Set(full.map((p) => p.seed_key)).size).toBe(full.length)
    expect(new Set(full.map((p) => p.handle)).size).toBe(full.length)
  })

  it("never redefines a key on a root-to-leaf path", () => {
    for (const c of categories) {
      const keys = effectiveAttributes(categoryChain(c.node.handle, byId), definitions as any).map((d) => d.key)
      expect([c.node.handle, new Set(keys).size]).toEqual([c.node.handle, keys.length])
    }
  })

  it("gives every product valid attributes, an active brand, a category and a seller of that category", () => {
    const brands = new Set(SEED_BRANDS.map((b) => b.slug))
    for (const p of full) {
      const effective = effectiveAttributes(categoryChain(p.category_handle, byId), definitions as any)
      const check = validateAttributeValues(effective, p.attributes)
      expect([p.seed_key, check.ok ? "ok" : (check as any).errors]).toEqual([p.seed_key, "ok"])
      expect(brands.has(p.brand_slug) && !INACTIVE_BRANDS.has(p.brand_slug)).toBe(true)
      expect(SEED_VENDORS.some((v) => v.code === p.vendor_code)).toBe(true)
      expect(p.variants.every((v) => v.price > 0 && /^[A-Za-z0-9._-]+$/.test(v.vendor_sku))).toBe(true)
    }
  })

  it("covers every moderation status and low and sold-out stock", () => {
    expect(new Set(full.map((p) => p.moderation))).toEqual(new Set(["approved", "pending", "rejected", "changes_requested", "draft"]))
    const stocks = full.flatMap((p) => p.variants.map((v) => v.stock))
    expect(stocks).toContain(0)
    expect(stocks.some((s) => s >= 1 && s <= 5)).toBe(true)
    // Business-only products exist (office and safety supplies).
    expect(full.some((p) => !p.consumer)).toBe(true)
  })

  it("creates Indian-formatted, fictional customers and valid GSTINs in every application state", () => {
    const customers = generateCustomers("full")
    expect(customers).toHaveLength(SIZES.full.customers)
    expect(new Set(customers.map((c) => c.email)).size).toBe(customers.length)
    for (const c of customers) {
      expect(c.email).toMatch(/@([a-z0-9-]+\.)?example\.in$/)
      expect(c.phone).toMatch(/^\+91 [6-9]\d{9}$/)
      expect(c.address.postal_code).toMatch(/^\d{6}$/)
      if (c.application) expect(validateGstin(c.application.gstin, c.application.state).ok).toBe(true)
    }
    expect(new Set(customers.filter((c) => c.application).map((c) => c.application!.status))).toEqual(new Set(["approved", "pending", "rejected"]))
  })

  it("rounds prices the Indian retail way", () => {
    expect([retailPrice(87), retailPrice(612), retailPrice(1312), retailPrice(54321)]).toEqual([89, 599, 1299, 54299])
  })
})
