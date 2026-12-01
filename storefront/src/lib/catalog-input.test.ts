import { test } from "node:test"
import assert from "node:assert/strict"
import { attributesFromCsv, csvHeaderError, parseSpecLines } from "./catalog-input.ts"

test("parses key = value specification lines", () => {
  assert.deepEqual(parseSpecLines("ram_gb = 16\n\n Processor=Intel Core i5 \r\nbacklit_keyboard=true"), {
    values: { ram_gb: "16", processor: "Intel Core i5", backlit_keyboard: "true" },
    errors: [],
  })
})

test("reports malformed, invalid and repeated keys", () => {
  assert.deepEqual(parseSpecLines("just text\n9lives = x\nram_gb=8\nram_gb=16").errors, [
    "Line 1: use key = value",
    'Line 2: "9lives" isn\'t a valid attribute key',
    "Line 4: ram_gb appears twice",
  ])
})

test("reads attr:<key> CSV columns and skips empty cells", () => {
  const cols = ["title", "attr:ram_gb", "attr:colour", "price"]
  assert.deepEqual(attributesFromCsv(cols, ["Laptop", "16", " ", "49999"]), { ram_gb: "16" })
})

test("explains the renamed price column and missing columns", () => {
  assert.match(csvHeaderError(["title", "vendor_sku", "reference_price", "stock"])!, /Rename the column reference_price to price/)
  assert.equal(csvHeaderError(["title", "vendor_sku", "stock"]), "Missing column(s): price")
  assert.equal(csvHeaderError(["title", "vendor_sku", "price", "stock", "category_handle"]), null)
})
