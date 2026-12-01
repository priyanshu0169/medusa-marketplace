import { test } from "node:test"
import assert from "node:assert/strict"
import { demoMode } from "./demo-mode.ts"

test("demo logins are hidden unless DEMO_MODE is exactly true", () => {
  assert.equal(demoMode({}), false)
  assert.equal(demoMode({ DEMO_MODE: "" }), false)
  assert.equal(demoMode({ DEMO_MODE: "false" }), false)
  assert.equal(demoMode({ DEMO_MODE: "1" }), false)
  assert.equal(demoMode({ DEMO_MODE: "true" }), true)
  assert.equal(demoMode({ DEMO_MODE: " TRUE " }), true)
})
