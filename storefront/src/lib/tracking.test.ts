import assert from "node:assert/strict"
import { test } from "node:test"
import { trackingSteps } from "./tracking.ts"

test("waiting for the seller: placed with its date, the rest upcoming", () => {
  const s = trackingSteps({ status: "pending", placedAt: "2026-11-19T10:00:00Z" })
  assert.deepEqual(s.map((x) => [x.key, x.state]), [["placed", "done"], ["confirmed", "current"], ["shipped", "upcoming"], ["delivered", "upcoming"]])
  assert.equal(s[0].at, "2026-11-19T10:00:00Z")
  assert.equal(s[1].at, null)
})

test("confirmed package shows when it was accepted; shipping stays upcoming", () => {
  const s = trackingSteps({ status: "accepted", placedAt: "a", decidedAt: "b" })
  assert.deepEqual(s.map((x) => [x.key, x.state, x.at]), [["placed", "done", "a"], ["confirmed", "done", "b"], ["shipped", "current", null], ["delivered", "upcoming", null]])
})

test("rejected package ends with Cancelled by seller and the reason", () => {
  const s = trackingSteps({ status: "rejected", placedAt: "a", decidedAt: "b", message: "Out of stock" })
  assert.deepEqual(s.map((x) => x.label), ["Placed", "Cancelled by seller"])
  assert.equal(s[1].note, "Out of stock")
})
