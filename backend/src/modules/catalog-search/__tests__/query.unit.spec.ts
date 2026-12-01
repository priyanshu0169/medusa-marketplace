import { applyCorrections, orderClause, parseSearchParams, priceBandSql, PRICE_BANDS, queryWords, textMatch, whereClause } from "../query"

const parse = (q: Record<string, unknown>) => {
  const r = parseSearchParams(q)
  if (!r.ok) throw new Error(r.error)
  return r.params
}

describe("parseSearchParams", () => {
  it("applies defaults", () => {
    expect(parse({})).toEqual({
      q: null, category: null, brand: [], vendor: [], price_min: null, price_max: null, rating: null, in_stock: false,
      attrs: {}, handles: null, sort: "relevance", page: 1, limit: 24,
    })
  })

  it("reads repeated and comma-separated lists, attributes and flags", () => {
    const p = parse({ q: "  laptop ", brand: ["zenbyte", "veda"], vendor: "a-1,b-2", "attr.ram_gb": ["16", "32"], in_stock: "true", page: "2", limit: "12", sort: "price_asc", rating: "4" })
    expect(p).toMatchObject({ q: "laptop", brand: ["zenbyte", "veda"], vendor: ["a-1", "b-2"], attrs: { ram_gb: ["16", "32"] }, in_stock: true, page: 2, limit: 12, sort: "price_asc", rating: 4 })
  })

  it("refuses invalid values, naming the parameter", () => {
    const err = (q: Record<string, unknown>) => (parseSearchParams(q) as { ok: false; error: string }).error
    expect(err({ limit: "500" })).toMatch(/^limit/)
    expect(err({ sort: "unknown" })).toMatch(/^sort/)
    expect(err({ price_min: "abc" })).toMatch(/^price_min/)
    expect(err({ price_min: "100", price_max: "10" })).toMatch(/price_min must not exceed/)
    expect(err({ page: "1.5" })).toMatch(/^page/)
    expect(err({ brand: "Not A Slug" })).toMatch(/^brand/)
    expect(err({ "attr.Bad Key": "x" })).toMatch(/attr\.Bad Key/)
    expect(err({ rating: "6" })).toMatch(/^rating/)
  })

  it("keeps handles in order and caps them", () => {
    expect(parse({ handles: "c,a,b" }).handles).toEqual(["c", "a", "b"])
    expect(parse({ handles: Array.from({ length: 60 }, (_, i) => `h${i}`).join(",") }).handles).toHaveLength(48)
  })
})

describe("query words and corrections", () => {
  it("splits on non-alphanumerics, keeps Unicode letters", () => {
    expect(queryWords("Pressure-Coker 5L, साड़ी")).toEqual(["pressure", "coker", "5l", "साड़ी"])
    expect(queryWords(null)).toEqual([])
  })

  it("applies corrections and reports a change", () => {
    expect(applyCorrections(["pressure", "coker"], ["pressure", "cooker"])).toEqual({ query: "pressure cooker", changed: true })
    expect(applyCorrections(["laptop"], [null])).toEqual({ query: "laptop", changed: false })
  })
})

describe("SQL fragments", () => {
  const base = parse({ category: "laptops", brand: "zenbyte", price_max: "50000", "attr.ram_gb": "16", in_stock: "1", rating: "4" })

  it("builds every filter with bindings, channel first", () => {
    const w = whereClause(base, "sc_1", null)
    expect(w.sql.split(" and ")[0]).toBe("channel_ids @> array[?]::text[]")
    expect(w.bindings).toEqual(["sc_1", "laptops", ["zenbyte"], 50000, 4, "ram_gb", ["16"]])
    expect(w.sql).toContain("in_stock")
  })

  it("leaves out the facet's own filter", () => {
    expect(whereClause(base, "sc_1", null, "brand").bindings).not.toContainEqual(["zenbyte"])
    expect(whereClause(base, "sc_1", null, "attr.ram_gb").bindings).not.toContain("ram_gb")
    expect(whereClause(base, "sc_1", null, "price").bindings).not.toContain(50000)
    expect(whereClause(base, "sc_1", null, "category").bindings).not.toContain("laptops")
  })

  it("adds the text match after the channel", () => {
    const w = whereClause(parse({}), "sc_1", textMatch("pressure cooker", "and"), undefined)
    expect(w.bindings).toEqual(["sc_1", "pressure cooker"])
    expect(textMatch("cotton kurta", "or").sql).toContain(" | ")
  })

  it("orders with a stable tie-break and keeps handle order", () => {
    expect(orderClause(parse({ sort: "price_asc" }), null).sql).toBe("min_price asc, product_id asc")
    expect(orderClause(parse({}), null).sql).toMatch(/^sales_count desc/)
    expect(orderClause(parse({}), textMatch("laptop", "and")).sql).toMatch(/^ts_rank_cd/)
    expect(orderClause(parse({ handles: "b,a" }), null)).toEqual({ sql: "array_position(?::text[], handle), product_id", bindings: [["b", "a"]] })
    for (const sort of ["price_desc", "newest", "rating", "popular"]) expect(orderClause(parse({ sort }), null).sql).toMatch(/product_id asc$/)
  })

  it("covers every price with exactly one band", () => {
    const sql = priceBandSql()
    expect(PRICE_BANDS).toHaveLength(8)
    expect(sql.startsWith("case when min_price < 500 then '0-500'")).toBe(true)
    expect(sql.endsWith("when min_price >= 50000 then '50000-' end")).toBe(true)
  })
})
