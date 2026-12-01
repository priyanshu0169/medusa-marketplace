import { test } from "node:test"
import assert from "node:assert/strict"
import { money } from "./money.ts"

test("formats INR with the en-IN locale", () => {
  assert.equal(money(1499, "inr"), "₹1,499.00")
  assert.equal(money(149999, "INR"), "₹1,49,999.00")
  assert.equal(money(0, "inr"), "₹0.00")
})

test("keeps other currencies in en-US and treats missing amounts as zero", () => {
  assert.equal(money(110, "usd"), "$110.00")
  assert.equal(money(null, "usd"), "$0.00")
  assert.equal(money(undefined), "₹0.00")
})
