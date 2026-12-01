import { cookies } from "next/headers"
import { cache } from "react"
import { BACKEND_URL } from "@/lib/medusa"

export const VENDOR_COOKIE = "mp_vendor_token"

export type Vendor = {
  id: string
  code: string
  name: string
  status: "active" | "onboarding" | "rejected" | "suspended"
  contact_name: string | null
  email: string | null
  phone: string | null
  description: string | null
  integration_type: string
  adapter_type: string
  commission_rate: number
  review_note: string | null
  reviewed_at: string | null
  created_at: string
}

export type VendorProduct = {
  offer_id: string
  product_id: string
  variant_id: string
  title: string
  description: string | null
  product_status: string
  moderation_status: "draft" | "pending" | "approved" | "rejected" | "changes_requested" | null
  moderation_reason: string | null
  vendor_sku: string
  /** Commission base: the selling price since D2. */
  reference_price: number
  /** What the buyer pays, GST included. */
  buyer_price: number
  currency_code: string | null
  category: string | null
  brand: string | null
  thumbnail: string | null
  in_stock: number | null
  reserved: number | null
  channels: string[]
}

export type VendorSuborder = {
  id: string
  reference: string
  status: "pending" | "accepted" | "rejected" | "needs_review"
  status_message: string | null
  external_order_id: string | null
  created_at: string
  vendor_payout: number
  currency_code?: string
  order_display_id: number | null
  ship_to: {
    first_name: string | null
    last_name: string | null
    company: string | null
    address_1: string | null
    city: string | null
    province: string | null
    postal_code: string | null
  } | null
  items: Array<{ product_title: string; vendor_sku: string; quantity: number; vendor_payout: number; in_stock: number | null }>
  can_accept: boolean
  shortages: Array<{ vendor_sku: string; ordered: number; in_stock: number }>
}

export class BackendError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message)
  }
}

/** Calls the Medusa backend; `token` defaults to the logged-in vendor's token. */
export async function vendorFetch<T>(
  path: string,
  init: { method?: string; body?: unknown; token?: string | null } = {}
): Promise<T> {
  const token = init.token === undefined ? (await cookies()).get(VENDOR_COOKIE)?.value : init.token
  const res = await fetch(`${BACKEND_URL}${path}`, {
    method: init.method ?? "GET",
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    cache: "no-store",
  })
  const text = await res.text()
  const data = text ? JSON.parse(text) : {}
  if (!res.ok) {
    throw new BackendError(data?.message ?? `Request failed (${res.status})`, res.status)
  }
  return data as T
}

/** The logged-in vendor, or null when signed out or the session expired. */
export const getVendor = cache(async (): Promise<Vendor | null> => {
  if (!(await cookies()).get(VENDOR_COOKIE)?.value) return null
  try {
    return (await vendorFetch<{ vendor: Vendor }>("/vendors/me")).vendor
  } catch (e) {
    // 404: the token outlived its vendor (e.g. after the demo database was reset).
    if (e instanceof BackendError && (e.status === 401 || e.status === 404)) return null
    throw e
  }
})

export const VENDOR_STATUS_TEXT: Record<Vendor["status"], string> = {
  active: "Active: approved products are listed",
  onboarding: "Pending review: your products stay hidden until the marketplace approves you",
  rejected: "Application rejected: the catalog is locked",
  suspended: "Suspended: the catalog is locked",
}
