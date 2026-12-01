import assert from "node:assert/strict"
import { test } from "node:test"
import { normalizeMobile, validateAddress, validateProfile } from "./account-validation.ts"

test("normalizeMobile accepts Indian mobile formats only", () => {
  assert.equal(normalizeMobile("+91 98765 43210"), "+919876543210")
  assert.equal(normalizeMobile("09876543210"), "+919876543210")
  assert.equal(normalizeMobile("9876543210"), "+919876543210")
  assert.equal(normalizeMobile("12345"), null)
  assert.equal(normalizeMobile("5876543210"), null)
})

test("profile: invalid phone is a field error; empty phone is allowed", () => {
  const bad = validateProfile({ first_name: "Asha", last_name: "Rao", phone: "12345" })
  assert.equal(bad.ok, false)
  assert.equal(!bad.ok && bad.errors.phone, "Enter a 10-digit mobile number")
  const good = validateProfile({ first_name: " Asha ", last_name: "Rao", phone: "", company_name: "" })
  assert.deepEqual(good, { ok: true, value: { first_name: "Asha", last_name: "Rao", phone: null, company_name: null } })
})

const pune = { first_name: "Asha", last_name: "Rao", address_1: "4 FC Road", city: "Pune", province: "mh", postal_code: "411001", phone: "9876543210", is_default_shipping: "on" }

test("address: Pune with PIN 411001 is valid and default", () => {
  const r = validateAddress(pune)
  assert.equal(r.ok, true)
  assert.equal(r.ok && r.value.province, "MH")
  assert.equal(r.ok && r.value.phone, "+919876543210")
  assert.equal(r.ok && r.value.is_default_shipping, true)
})

test("address: short PIN, unknown state and missing city are field errors", () => {
  const r = validateAddress({ ...pune, postal_code: "4110", province: "XX", city: " " })
  assert.equal(r.ok, false)
  assert.deepEqual(!r.ok && r.errors, { city: "Enter the city", province: "Choose a state", postal_code: "Enter a 6-digit PIN code" })
})
