import assert from "node:assert/strict"
import { test } from "node:test"
import {
  activeFilterCount,
  highlightParts,
  pushRecentSearch,
  RECENT_SEARCHES_MAX,
  clearFilters,
  listingParams,
  pageHref,
  parseRecent,
  pushRecent,
  RECENT_MAX,
  setParams,
  toggleValue,
  values,
} from "./search-url.ts"

test("listingParams keeps listing parameters only, joins repeated values and drops empties", () => {
  const p = listingParams({ q: " kurta ", brand: ["a", "b"], foo: "x", "attr.colour": "Red", "attr.Bad Key": "y", rating: "" })
  assert.equal(p.toString(), "attr.colour=Red&brand=a%2Cb&q=kurta")
})

test("toggleValue adds and removes one value and resets the page", () => {
  const p = new URLSearchParams("q=tea&brand=a&page=3")
  assert.equal(toggleValue("/search", p, "brand", "b"), "/search?q=tea&brand=a%2Cb")
  assert.equal(toggleValue("/search", p, "brand", "a"), "/search?q=tea")
})

test("setParams removes null values; pageHref keeps filters and drops page 1", () => {
  const p = new URLSearchParams("q=tea&sort=newest&page=2")
  assert.equal(setParams("/search", p, { sort: null }), "/search?q=tea")
  assert.equal(pageHref("/search", p, 1), "/search?q=tea&sort=newest")
  assert.equal(pageHref("/search", p, 4), "/search?q=tea&sort=newest&page=4")
})

test("clearFilters keeps the query and sort", () => {
  const p = new URLSearchParams("q=tea&sort=rating&brand=a&in_stock=true&price_min=500&price_max=1000")
  assert.equal(clearFilters("/c/tea", p), "/c/tea?q=tea&sort=rating")
})

test("activeFilterCount counts each value and a price band once", () => {
  const p = new URLSearchParams("q=tea&brand=a,b&price_min=500&price_max=1000&in_stock=true&attr.colour=Red&page=2")
  assert.equal(activeFilterCount(p), 5)
  assert.deepEqual(values(p, "brand"), ["a", "b"])
})

test("recently viewed: newest first, no duplicates, capped, invalid handles ignored", () => {
  assert.deepEqual(parseRecent("b,a,b,<script>,c"), ["b", "a", "c"])
  assert.equal(pushRecent("b,a,c", "a"), "a,b,c")
  assert.equal(pushRecent(null, "x"), "x")
  assert.equal(pushRecent("a", "Bad Handle"), "a")
  let v = ""
  for (let i = 0; i < 20; i++) v = pushRecent(v, `p-${i}`)
  assert.equal(parseRecent(v).length, RECENT_MAX)
  assert.equal(parseRecent(v)[0], "p-19")
  assert.deepEqual(parseRecent("%E0%A4%A"), [])
})

test("recent searches: newest first, case-insensitive duplicates dropped, blanks ignored, capped", () => {
  assert.deepEqual(pushRecentSearch(["kurta", "Laptop"], "  laptop  "), ["laptop", "kurta"])
  assert.deepEqual(pushRecentSearch(["kurta"], "   "), ["kurta"])
  assert.deepEqual(pushRecentSearch("not a list", "saree"), ["saree"])
  assert.deepEqual(pushRecentSearch([1, null, "mug"], "x".repeat(81)), ["mug"])
  const many = Array.from({ length: 10 }, (_, i) => `term ${i}`)
  assert.equal(pushRecentSearch(many, "new").length, RECENT_SEARCHES_MAX)
})

test("highlightParts marks each query word, case-insensitively, and escapes regex characters", () => {
  assert.deepEqual(highlightParts("Silk Saree Blue", "saree"), [
    { text: "Silk ", match: false },
    { text: "Saree", match: true },
    { text: " Blue", match: false },
  ])
  assert.deepEqual(highlightParts("C++ Primer", "c++"), [{ text: "C++", match: true }, { text: " Primer", match: false }])
  assert.deepEqual(highlightParts("Mug", "a"), [{ text: "Mug", match: false }])
})
