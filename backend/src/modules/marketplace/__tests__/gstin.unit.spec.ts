import { gstinCheckChar, validateGstin } from "../gstin"

describe("validateGstin", () => {
  it("accepts a valid GSTIN and returns its state code", () => {
    expect(validateGstin("27AAPFU0939F1ZV")).toEqual({ ok: true, gstin: "27AAPFU0939F1ZV", stateCode: "27" })
  })

  it("normalises lower case and spaces", () => {
    expect(validateGstin(" 27aapfu0939f 1zv ")).toEqual({ ok: true, gstin: "27AAPFU0939F1ZV", stateCode: "27" })
  })

  it("refuses a malformed value", () => {
    for (const bad of ["", "27AAPFU0939F1Z", "27AAPFU0939F1YV", "27AAPFU0939F0ZV", "2XAAPFU0939F1ZV"]) {
      const r = validateGstin(bad)
      expect(r.ok).toBe(false)
      expect((r as any).error).toMatch(/15 characters/)
    }
  })

  it("refuses an unknown state code", () => {
    const first14 = "99AAPFU0939F1Z"
    const r = validateGstin(first14 + gstinCheckChar(first14))
    expect(r).toEqual({ ok: false, error: "GSTIN state code 99 doesn't exist" })
  })

  it("refuses a wrong check character", () => {
    expect(validateGstin("27AAPFU0939F1ZA")).toEqual({ ok: false, error: "GSTIN check digit doesn't match" })
  })

  it("checks the declared state", () => {
    expect(validateGstin("27AAPFU0939F1ZV", "MH").ok).toBe(true)
    expect(validateGstin("27AAPFU0939F1ZV", "ka")).toEqual({ ok: false, error: "GSTIN state code doesn't match the state" })
    expect(validateGstin("29AAPFU0939F1ZR", "KA").ok).toBe(true)
    expect(validateGstin("27AAPFU0939F1ZV", "XX")).toEqual({ ok: false, error: "Unknown state XX" })
  })
})
