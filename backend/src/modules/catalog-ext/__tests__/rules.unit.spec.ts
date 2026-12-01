import {
  categoryChain,
  definitionError,
  descendantIds,
  effectiveAttributes,
  findKeyConflict,
  validateAttributeValues,
  type AttributeDefinitionLike,
} from "../rules/attributes"
import { effectiveGstSlab, gstRateName, gstTypeName, isGstSlab } from "../rules/gst"
import { changedModeratedFields, decisionReasonError, nextModerationState, productStatusFor } from "../rules/moderation"

const categories = [
  { id: "electronics", parent_category_id: null },
  { id: "laptops", parent_category_id: "electronics" },
  { id: "gaming", parent_category_id: "laptops" },
  { id: "phones", parent_category_id: "electronics" },
  { id: "fashion", parent_category_id: null },
]
const byId = new Map(categories.map((c) => [c.id, c]))

const def = (category_id: string, key: string, type: AttributeDefinitionLike["type"], extra: Partial<AttributeDefinitionLike> = {}) =>
  ({ id: `${category_id}:${key}`, category_id, key, label: key, type, is_required: false, ...extra }) as AttributeDefinitionLike

const definitions = [
  def("electronics", "warranty_months", "number", { is_required: true }),
  def("laptops", "ram_gb", "number", { is_required: true, unit: "GB", sort: 1 }),
  def("laptops", "processor", "enum", { options: ["Intel Core i5", "AMD Ryzen 5"], sort: 2 }),
  def("laptops", "backlit_keyboard", "boolean", { sort: 3 }),
  def("gaming", "gpu", "text"),
  def("fashion", "size", "enum", { options: ["S", "M", "L"] }),
]

describe("category attributes", () => {
  it("builds the chain nearest first and stops on cycles", () => {
    expect(categoryChain("gaming", byId)).toEqual(["gaming", "laptops", "electronics"])
    const loop = new Map([
      ["a", { id: "a", parent_category_id: "b" }],
      ["b", { id: "b", parent_category_id: "a" }],
    ])
    expect(categoryChain("a", loop)).toEqual(["a", "b"])
    expect(categoryChain("missing", byId)).toEqual([])
  })

  it("lists descendants", () => {
    expect(descendantIds("electronics", categories).sort()).toEqual(["gaming", "laptops", "phones"])
    expect(descendantIds("gaming", categories)).toEqual([])
  })

  it("inherits ancestor definitions, root first", () => {
    const keys = effectiveAttributes(categoryChain("laptops", byId), definitions).map((d) => d.key)
    expect(keys).toEqual(["warranty_months", "ram_gb", "processor", "backlit_keyboard"])
    expect(effectiveAttributes(categoryChain("gaming", byId), definitions).map((d) => d.key)).toContain("gpu")
    expect(effectiveAttributes(categoryChain("phones", byId), definitions).map((d) => d.key)).toEqual(["warranty_months"])
  })

  it("finds key conflicts with ancestors, itself and descendants", () => {
    expect(findKeyConflict("gaming", "ram_gb", categories, definitions)?.category_id).toBe("laptops")
    expect(findKeyConflict("electronics", "gpu", categories, definitions)?.category_id).toBe("gaming")
    expect(findKeyConflict("phones", "ram_gb", categories, definitions)).toBeUndefined()
    expect(findKeyConflict("fashion", "ram_gb", categories, definitions)).toBeUndefined()
  })

  it("checks a definition's shape", () => {
    expect(definitionError({ key: "ram_gb", type: "number" })).toBeNull()
    expect(definitionError({ key: "RAM", type: "number" })).toMatch(/key/)
    expect(definitionError({ key: "x", type: "date" })).toMatch(/type/)
    expect(definitionError({ key: "x", type: "enum", options: [] })).toMatch(/at least one/)
    expect(definitionError({ key: "x", type: "enum", options: ["a", "a"] })).toMatch(/unique/)
    expect(definitionError({ key: "x", type: "text", options: ["a"] })).toMatch(/only enum/)
  })
})

describe("validateAttributeValues", () => {
  const laptop = effectiveAttributes(categoryChain("laptops", byId), definitions)

  it("returns typed values", () => {
    const r = validateAttributeValues(laptop, { warranty_months: 12, ram_gb: "16", processor: "AMD Ryzen 5", backlit_keyboard: "true" })
    expect(r).toEqual({
      ok: true,
      values: [
        expect.objectContaining({ key: "warranty_months", value_number: 12 }),
        expect.objectContaining({ key: "ram_gb", value_number: 16, attribute_definition_id: "laptops:ram_gb" }),
        expect.objectContaining({ key: "processor", value_text: "AMD Ryzen 5" }),
        expect.objectContaining({ key: "backlit_keyboard", value_boolean: true }),
      ],
    })
  })

  it("names missing required attributes", () => {
    const r = validateAttributeValues(laptop, { warranty_months: 12 })
    expect(r).toEqual({ ok: false, errors: ["ram_gb is required"] })
  })

  it("refuses wrong types, options and unknown keys, all at once", () => {
    const r = validateAttributeValues(laptop, {
      warranty_months: 12,
      ram_gb: "sixteen",
      processor: "M3",
      backlit_keyboard: "yes",
      colour: "red",
    })
    expect(r.ok).toBe(false)
    expect((r as any).errors).toEqual([
      "Unknown attribute colour",
      "ram_gb must be a number",
      "processor must be one of Intel Core i5, AMD Ryzen 5",
      "backlit_keyboard must be true or false",
    ])
  })

  it("limits text length and drops blank optional values", () => {
    const gaming = effectiveAttributes(categoryChain("gaming", byId), definitions)
    const base = { warranty_months: 12, ram_gb: 16 }
    expect(validateAttributeValues(gaming, { ...base, gpu: "x".repeat(201) }).ok).toBe(false)
    const r = validateAttributeValues(gaming, { ...base, gpu: " ", processor: null })
    expect(r.ok && r.values.map((v) => v.key)).toEqual(["warranty_months", "ram_gb"])
  })
})

describe("GST slabs", () => {
  const metas = new Map([["laptops", { category_id: "laptops", gst_rate_bps: 1800, hsn_code: "8471" }], ["fashion", { category_id: "fashion", gst_rate_bps: 500 }]])

  it("uses the nearest record, else 18%", () => {
    expect(effectiveGstSlab(categoryChain("gaming", byId), metas)).toEqual({ gst_rate_bps: 1800, hsn_code: "8471", source_category_id: "laptops" })
    expect(effectiveGstSlab(categoryChain("fashion", byId), metas).gst_rate_bps).toBe(500)
    expect(effectiveGstSlab(categoryChain("phones", byId), metas)).toEqual({ gst_rate_bps: 1800, hsn_code: null, source_category_id: null })
  })

  it("names types and rates, and accepts only the five slabs", () => {
    expect(gstTypeName(1800)).toBe("GST 18%")
    expect(gstTypeName(0)).toBe("GST 0%")
    expect(gstRateName(500)).toBe("GST 5% (simulated)")
    expect([0, 500, 1200, 1800, 2800].every(isGstSlab)).toBe(true)
    expect([1500, 18, "1800", null].some(isGstSlab)).toBe(false)
  })
})

describe("moderation", () => {
  it("allows submission from draft, rejected and changes requested only", () => {
    for (const s of ["draft", "rejected", "changes_requested"] as const) expect(nextModerationState(s, "submit")).toEqual({ ok: true, status: "pending" })
    expect(nextModerationState("pending", "submit").ok).toBe(false)
    expect(nextModerationState("approved", "submit").ok).toBe(false)
  })

  it("allows decisions on pending products only", () => {
    expect(nextModerationState("pending", "approve")).toEqual({ ok: true, status: "approved" })
    expect(nextModerationState("pending", "reject")).toEqual({ ok: true, status: "rejected" })
    expect(nextModerationState("pending", "request_changes")).toEqual({ ok: true, status: "changes_requested" })
    expect(nextModerationState("approved", "approve")).toEqual({ ok: false, error: "Only pending products can be reviewed; this one is approved" })
    expect(nextModerationState("rejected", "reject").ok).toBe(false)
  })

  it("sends approved products back to review on moderated edits only", () => {
    expect(nextModerationState("approved", "edit_moderated")).toEqual({ ok: true, status: "pending" })
    expect(nextModerationState("rejected", "edit_moderated")).toEqual({ ok: true, status: "rejected" })
    expect(changedModeratedFields({ title: "A" }, { title: "B" })).toEqual(["title"])
    expect(changedModeratedFields({ title: "A", attributes: { b: 1, a: 2 } }, { title: "A", attributes: { a: 2, b: 1 } })).toEqual([])
    expect(changedModeratedFields({ title: "A" }, {})).toEqual([])
    expect(changedModeratedFields({ images: ["x"] }, { images: ["x", "y"] })).toEqual(["images"])
  })

  it("maps moderation to Medusa product status", () => {
    expect(productStatusFor("approved")).toBe("published")
    expect(productStatusFor("pending")).toBe("proposed")
    expect(productStatusFor("rejected")).toBe("rejected")
    expect(productStatusFor("changes_requested")).toBe("draft")
    expect(productStatusFor("draft")).toBe("draft")
  })

  it("requires a reason for reject and request changes", () => {
    expect(decisionReasonError("approve", undefined)).toBeNull()
    expect(decisionReasonError("reject", " ab ")).toMatch(/3 characters/)
    expect(decisionReasonError("request_changes", "Images missing")).toBeNull()
  })
})
