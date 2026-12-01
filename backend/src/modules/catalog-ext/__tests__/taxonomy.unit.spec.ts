import { resolveTaxonomyRows, TaxonomyData } from "../rules/taxonomy"

const data: TaxonomyData = {
  categories: [
    { id: "c-el", handle: "electronics", name: "Electronics", parent_category_id: null, is_active: true },
    { id: "c-lap", handle: "laptops", name: "Laptops", parent_category_id: "c-el", is_active: true },
    { id: "c-game", handle: "gaming-laptops", name: "Gaming Laptops", parent_category_id: "c-lap", is_active: true },
    { id: "c-old", handle: "retired", name: "Retired", parent_category_id: null, is_active: false },
    { id: "c-fash", handle: "fashion", name: "Fashion", parent_category_id: null, is_active: true },
  ],
  definitions: [
    { id: "d1", category_id: "c-el", key: "warranty_months", label: "Warranty", type: "number", unit: "months", is_required: false },
    { id: "d2", category_id: "c-lap", key: "ram_gb", label: "RAM", type: "number", unit: "GB", is_required: true },
  ],
  metas: [
    { category_id: "c-lap", gst_rate_bps: 1800, hsn_code: "8471" },
    { category_id: "c-fash", gst_rate_bps: 500, hsn_code: "6203" },
  ],
  brands: [
    { id: "b1", slug: "asus", name: "Asus", is_active: true },
    { id: "b2", slug: "oldco", name: "OldCo", is_active: false },
  ],
  gstTypeIds: { "GST 18%": "t18", "GST 5%": "t5" },
}

describe("resolveTaxonomyRows", () => {
  it("resolves category, brand, inherited GST type and typed attribute values", () => {
    const r = resolveTaxonomyRows(data, [{ category_handle: "gaming-laptops", brand_slug: "asus", attributes: { ram_gb: 16, warranty_months: "12" } }])
    expect(r).toEqual({
      ok: true,
      rows: [
        {
          category_id: "c-game",
          brand_id: "b1",
          gst_rate_bps: 1800,
          hsn_code: "8471",
          type_id: "t18",
          values: [
            expect.objectContaining({ key: "warranty_months", value_number: 12 }),
            expect.objectContaining({ key: "ram_gb", value_number: 16 }),
          ],
        },
      ],
    })
  })

  it("allows a row without taxonomy (default 18%, no type when the market isn't set up)", () => {
    const r = resolveTaxonomyRows({ ...data, gstTypeIds: {} }, [{}])
    expect(r).toEqual({ ok: true, rows: [{ category_id: null, brand_id: null, gst_rate_bps: 1800, hsn_code: null, type_id: null, values: [] }] })
  })

  it("reports every problem, naming the row, when there are several rows", () => {
    const r = resolveTaxonomyRows(data, [
      { category_handle: "fashion", brand_slug: "asus" },
      { category_handle: "nope" },
      { category_handle: "retired", brand_slug: "oldco" },
      { category_handle: "laptops", attributes: { ram_gb: "sixteen", colour: "red" } },
    ])
    expect(r).toEqual({
      ok: false,
      errors: [
        'Row 2: Unknown category "nope"',
        'Row 3: Unknown category "retired"',
        'Row 3: Brand "oldco" doesn\'t exist or is inactive',
        "Row 4: Unknown attribute colour",
        "Row 4: ram_gb must be a number",
      ],
    })
  })

  it("reports only the unknown category, not every attribute sent with it", () => {
    expect(resolveTaxonomyRows(data, [{ category_handle: "nope", attributes: { ram_gb: 16, warranty_months: 12 } }])).toEqual({
      ok: false,
      errors: ['Unknown category "nope"'],
    })
  })

  it("names the missing required attribute for a single product", () => {
    expect(resolveTaxonomyRows(data, [{ category_handle: "laptops" }])).toEqual({ ok: false, errors: ["ram_gb is required"] })
  })
})
