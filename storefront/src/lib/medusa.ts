import Medusa from "@medusajs/js-sdk"
import { cookies } from "next/headers"
import { cache } from "react"

export const BACKEND_URL = process.env.MEDUSA_BACKEND_URL ?? "http://localhost:9100"

export type Channel = { code: string; name: string; sales_channel_id: string; publishable_key: string }
export type Tenant = {
  slug: string
  name: string
  tagline: string | null
  logo_text: string
  primary_color: string
  accent_color: string
  enabled_channels: string[]
  default_channel: string
  is_default: boolean
}
export type StorefrontConfig = {
  region: { id: string; name: string; currency_code: string; countries?: { iso_2: string }[] } | null
  channels: Channel[]
  tenants: Tenant[]
  /** Payment methods the backend can verify. Missing on backends older than this field: treat as unavailable. */
  payments?: { paypal: boolean; cod?: boolean }
}

export type Customer = {
  id: string
  email: string
  first_name: string | null
  last_name: string | null
  company_name: string | null
  phone: string | null
}

export const COOKIE = {
  channel: "mp_channel",
  token: "mp_token",
  cart: (channel: string) => `mp_cart_${channel}`,
}

/** Public bootstrap: tenants, channels (with publishable keys) and region. */
export const getStorefrontConfig = cache(async (): Promise<StorefrontConfig> => {
  const res = await fetch(`${BACKEND_URL}/marketplace/storefront-config`, { cache: "no-store" })
  if (!res.ok) {
    throw new Error(`Medusa backend not reachable at ${BACKEND_URL} (${res.status}). Is it running?`)
  }
  return res.json()
})

/** Resolves the storefront brand (the single default tenant) and the channel chosen in the header. */
export const getContext = cache(async () => {
  const config = await getStorefrontConfig()
  const jar = await cookies()
  // One storefront: always the default brand (any old clinic-store cookie is ignored).
  const tenant = config.tenants.find((t) => t.is_default) ?? config.tenants[0]
  const requested = jar.get(COOKIE.channel)?.value
  const channelCode =
    requested && tenant.enabled_channels.includes(requested) ? requested : tenant.default_channel
  const channel = config.channels.find((c) => c.code === channelCode)
  if (!channel) {
    throw new Error(`No publishable key configured for channel "${channelCode}". Did you run the seed?`)
  }
  // A login cookie can outlive its customer (e.g. after the demo database is reset):
  // the JWT still verifies, but the customer is gone. Treat that as signed out.
  const cookieToken = jar.get(COOKIE.token)?.value
  const customer = cookieToken ? await retrieveCustomer(cookieToken, channel.publishable_key) : null
  const token = customer ? cookieToken : undefined
  const cartId = customer ? jar.get(COOKIE.cart(channel.code))?.value : undefined
  return { config, tenant, channel, token, customer, buyerEmail: customer?.email, cartId, region: config.region! }
})

/** The signed-in shopper, or null when the token is missing, expired or not a customer's. */
export async function retrieveCustomer(token: string, publishableKey: string): Promise<Customer | null> {
  const res = await fetch(
    `${BACKEND_URL}/store/customers/me?fields=id,email,first_name,last_name,company_name,phone`,
    { headers: { authorization: `Bearer ${token}`, "x-publishable-api-key": publishableKey }, cache: "no-store" }
  )
  return res.ok ? (await res.json()).customer : null
}

export const displayName = (c: Customer) => [c.first_name, c.last_name].filter(Boolean).join(" ") || c.email

/** Only same-site paths are allowed as post-login destinations. */
export const safeReturnTo = (value: unknown) => {
  const v = String(value ?? "")
  return v.startsWith("/") && !v.startsWith("//") ? v : "/"
}

/** JS SDK scoped to the active channel's publishable key. Tokens are passed per request. */
export async function getSdk() {
  const { channel } = await getContext()
  return new Medusa({
    baseUrl: BACKEND_URL,
    publishableKey: channel.publishable_key,
    auth: { type: "jwt", jwtTokenStorageMethod: "nostore" },
  })
}

export async function authHeaders(): Promise<Record<string, string>> {
  const { token } = await getContext()
  return token ? { authorization: `Bearer ${token}` } : {}
}

export type BusinessVerification = {
  application: {
    id: string
    legal_name: string
    gstin: string
    state_code: string
    status: "pending" | "approved" | "rejected"
    note: string | null
    created_at: string
  } | null
  verified: boolean
}

/** The signed-in customer's business verification (no customer: nothing applied, not verified). */
export async function getBusinessVerification(): Promise<BusinessVerification> {
  const { token, channel } = await getContext()
  if (!token) return { application: null, verified: false }
  const res = await fetch(`${BACKEND_URL}/store/marketplace/business-verification`, {
    headers: { authorization: `Bearer ${token}`, "x-publishable-api-key": channel.publishable_key },
    cache: "no-store",
  })
  return res.ok ? res.json() : { application: null, verified: false }
}

// Re-exported so existing imports keep working; the formatter is in money.ts (unit-tested without Next).
export { money } from "./money"
