/*
 * Validation of the profile and address forms (Indian formats). Returns field errors keyed by input name.
 * Framework-free so `node --test` runs src/lib/account-validation.test.ts directly.
 */

export type FieldErrors = Record<string, string>

const STATE_CODES = new Set([
  "AN", "AP", "AR", "AS", "BR", "CH", "CT", "DH", "DL", "GA", "GJ", "HR", "HP", "JK", "JH", "KA", "KL", "LA", "LD", "MP",
  "MH", "MN", "ML", "MZ", "NL", "OR", "PY", "PB", "RJ", "SK", "TN", "TG", "TR", "UP", "UT", "WB",
])

/** "+91 98765 43210", "09876543210" or "9876543210" to "+919876543210"; null when it isn't an Indian mobile number. */
export function normalizeMobile(raw: string): string | null {
  const digits = raw.replace(/[\s()-]/g, "")
  const m = /^(?:\+91|0091|91|0)?([6-9]\d{9})$/.exec(digits)
  return m ? `+91${m[1]}` : null
}

const clean = (v: unknown, max = 120) => String(v ?? "").trim().slice(0, max)

export type ProfileInput = { first_name: string; last_name: string; phone: string | null; company_name: string | null }

export function validateProfile(form: Record<string, unknown>): { ok: true; value: ProfileInput } | { ok: false; errors: FieldErrors } {
  const errors: FieldErrors = {}
  const first_name = clean(form.first_name, 60)
  const last_name = clean(form.last_name, 60)
  const phoneRaw = clean(form.phone, 20)
  const company_name = clean(form.company_name, 120) || null
  if (!first_name) errors.first_name = "Enter your first name"
  if (!last_name) errors.last_name = "Enter your last name"
  const phone = phoneRaw ? normalizeMobile(phoneRaw) : null
  if (phoneRaw && !phone) errors.phone = "Enter a 10-digit mobile number"
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value: { first_name, last_name, phone, company_name } }
}

export type AddressInput = {
  first_name: string
  last_name: string
  company: string | null
  address_1: string
  address_2: string | null
  city: string
  province: string
  postal_code: string
  phone: string
  country_code: "in"
  is_default_shipping: boolean
}

export function validateAddress(form: Record<string, unknown>): { ok: true; value: AddressInput } | { ok: false; errors: FieldErrors } {
  const errors: FieldErrors = {}
  const value = {
    first_name: clean(form.first_name, 60),
    last_name: clean(form.last_name, 60),
    company: clean(form.company) || null,
    address_1: clean(form.address_1, 200),
    address_2: clean(form.address_2, 200) || null,
    city: clean(form.city, 80),
    province: clean(form.province, 4).toUpperCase(),
    postal_code: clean(form.postal_code, 10).replace(/\s/g, ""),
    phone: clean(form.phone, 20),
    country_code: "in" as const,
    is_default_shipping: form.is_default_shipping === "on" || form.is_default_shipping === "true" || form.is_default_shipping === true,
  }
  if (!value.first_name) errors.first_name = "Enter a first name"
  if (!value.last_name) errors.last_name = "Enter a last name"
  if (!value.address_1) errors.address_1 = "Enter the house number and street"
  if (!value.city) errors.city = "Enter the city"
  if (!STATE_CODES.has(value.province)) errors.province = "Choose a state"
  if (!/^[1-9]\d{5}$/.test(value.postal_code)) errors.postal_code = "Enter a 6-digit PIN code"
  const phone = normalizeMobile(value.phone)
  if (!phone) errors.phone = "Enter a 10-digit mobile number"
  else value.phone = phone
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value }
}
