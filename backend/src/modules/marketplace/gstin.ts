/**
 * GSTIN (Indian GST identification number) validation, framework-free.
 *
 *   27 AAPFU0939F 1 Z V
 *   │  │          │ │ └ check character (base-36 checksum of the first 14)
 *   │  │          │ └── always "Z"
 *   │  │          └──── entity number (1-9, A-Z)
 *   │  └─────────────── PAN: 5 letters, 4 digits, 1 letter
 *   └────────────────── state code 01-38
 */

const CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ"
const FORMAT = /^(\d{2})[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/

/** GST state codes by ISO 3166-2:IN subdivision (without the "IN-" prefix). */
export const GST_STATE_CODES: Record<string, string> = {
  JK: "01", HP: "02", PB: "03", CH: "04", UT: "05", HR: "06", DL: "07", RJ: "08", UP: "09", BR: "10",
  SK: "11", AR: "12", NL: "13", MN: "14", MZ: "15", TR: "16", ML: "17", AS: "18", WB: "19", JH: "20",
  OR: "21", CT: "22", MP: "23", GJ: "24", DH: "26", MH: "27", KA: "29", GA: "30", LD: "31", KL: "32",
  TN: "33", PY: "34", AN: "35", TG: "36", AP: "37", LA: "38",
}

/** The check character for the first 14 characters of a GSTIN. */
export function gstinCheckChar(first14: string): string {
  let sum = 0
  for (let i = 0; i < 14; i++) {
    const product = CHARS.indexOf(first14[i]) * (i % 2 === 0 ? 1 : 2)
    sum += Math.floor(product / 36) + (product % 36)
  }
  return CHARS[(36 - (sum % 36)) % 36]
}

export type GstinCheck = { ok: true; gstin: string; stateCode: string } | { ok: false; error: string }

/** Validates format, state code range, check character and (when given) the state the business declared. */
export function validateGstin(raw: string, state?: string): GstinCheck {
  const gstin = String(raw ?? "").replace(/\s+/g, "").toUpperCase()
  const m = FORMAT.exec(gstin)
  if (!m) return { ok: false, error: "GSTIN must be 15 characters: state code, PAN, entity number, Z and a check character" }
  const stateCode = m[1]
  if (!Object.values(GST_STATE_CODES).includes(stateCode)) return { ok: false, error: `GSTIN state code ${stateCode} doesn't exist` }
  if (gstinCheckChar(gstin.slice(0, 14)) !== gstin[14]) return { ok: false, error: "GSTIN check digit doesn't match" }
  if (state !== undefined) {
    const expected = GST_STATE_CODES[String(state).trim().toUpperCase()]
    if (!expected) return { ok: false, error: `Unknown state ${state}` }
    if (expected !== stateCode) return { ok: false, error: "GSTIN state code doesn't match the state" }
  }
  return { ok: true, gstin, stateCode }
}
