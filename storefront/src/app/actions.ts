"use server"

import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { revalidatePath } from "next/cache"
import { normalizeMobile } from "@/lib/account-validation"
import { demoAddress } from "@/lib/demo-buyers"
import { authHeaders, BACKEND_URL, COOKIE, getContext, getSdk, retrieveCustomer, safeReturnTo } from "@/lib/medusa"

// Secure in production builds; browsers also accept Secure cookies on http://localhost, so local demos still work.
const cookieOpts = { httpOnly: true, sameSite: "lax" as const, path: "/", secure: process.env.NODE_ENV === "production" }
const errorMessage = (e: unknown) => (e as Error)?.message ?? String(e)

async function clearCarts() {
  const jar = await cookies()
  const { config } = await getContext()
  for (const c of config.channels) jar.delete(COOKIE.cart(c.code))
}

export async function selectChannel(formData: FormData) {
  const jar = await cookies()
  const channel = String(formData.get("channel"))
  jar.set(COOKIE.channel, channel, cookieOpts)
  redirect(withNotice("/", `channel-${channel}`))
}

/** Medusa's built-in customer auth: POST /auth/customer/emailpass[/register]. */
async function customerAuth(email: string, password: string, register = false) {
  const res = await fetch(`${BACKEND_URL}/auth/customer/emailpass${register ? "/register" : ""}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
    cache: "no-store",
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || !data.token) {
    throw new Error(register ? data?.message ?? "Could not create the login" : "Email or password is incorrect")
  }
  return data.token as string
}

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim()
/** Appends ?notice=<key>; the shop's toast component turns it into a notification. */
const withNotice = (path: string, notice: string) => `${path}${path.includes("?") ? "&" : "?"}notice=${notice}`
const backTo = (path: string, returnTo: string, error: unknown) =>
  redirect(`${path}?returnTo=${encodeURIComponent(returnTo)}&error=${encodeURIComponent(errorMessage(error))}`)

async function startSession(token: string) {
  await clearCarts()
  ;(await cookies()).set(COOKIE.token, token, cookieOpts)
}

export async function buyerLogin(formData: FormData) {
  const returnTo = safeReturnTo(formData.get("returnTo"))
  try {
    const token = await customerAuth(text(formData, "email").toLowerCase(), String(formData.get("password") ?? ""))
    // The same email can be a vendor login without a shopper account.
    const { channel } = await getContext()
    if (!(await retrieveCustomer(token, channel.publishable_key))) {
      throw new Error("This email has no shopper account yet. Create one first.")
    }
    await startSession(token)
  } catch (e) {
    backTo("/login", returnTo, e)
  }
  redirect(withNotice(returnTo, "signed-in"))
}

/** Sign-up: create the login, create the Medusa customer, then sign in. */
export async function buyerRegister(formData: FormData) {
  const returnTo = safeReturnTo(formData.get("returnTo"))
  const email = text(formData, "email").toLowerCase()
  const password = String(formData.get("password") ?? "")
  try {
    if (password.length < 8) throw new Error("Use a password of at least 8 characters")
    const phoneRaw = text(formData, "phone")
    const phone = phoneRaw ? normalizeMobile(phoneRaw) : null
    if (phoneRaw && !phone) throw new Error("Enter a 10-digit mobile number, or leave it empty")
    // An existing login (e.g. a vendor's) can be reused if the password matches.
    const registrationToken = await customerAuth(email, password, true).catch(() =>
      customerAuth(email, password).catch(() => {
        throw new Error("An account with this email already exists. Sign in instead.")
      })
    )
    const { channel } = await getContext()
    if (await retrieveCustomer(registrationToken, channel.publishable_key)) {
      throw new Error("An account with this email already exists. Sign in instead.")
    }
    const res = await fetch(`${BACKEND_URL}/store/customers`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${registrationToken}`,
        "x-publishable-api-key": channel.publishable_key,
      },
      body: JSON.stringify({
        email,
        first_name: text(formData, "first_name"),
        last_name: text(formData, "last_name"),
        company_name: text(formData, "company_name") || undefined,
        phone: phone ?? undefined,
      }),
      cache: "no-store",
    })
    if (!res.ok) {
      throw new Error((await res.json().catch(() => ({})))?.message ?? `Could not create the account (${res.status})`)
    }
    // The registration token predates the customer; sign in again for one carrying the customer id.
    await startSession(await customerAuth(email, password))
  } catch (e) {
    backTo("/register", returnTo, e)
  }
  redirect(withNotice(returnTo, "welcome"))
}

/** Business verification application: the backend validates the GSTIN and answers 409 if one is open. */
export async function applyForBusinessVerification(formData: FormData) {
  const { token, channel } = await getContext()
  if (!token) redirect("/login?returnTo=/account/business")
  try {
    const res = await fetch(`${BACKEND_URL}/store/marketplace/business-verification`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${token}`,
        "x-publishable-api-key": channel.publishable_key,
      },
      body: JSON.stringify({ legal_name: text(formData, "legal_name"), gstin: text(formData, "gstin"), state: text(formData, "state") }),
      cache: "no-store",
    })
    if (!res.ok) {
      throw new Error((await res.json().catch(() => ({})))?.message ?? `Could not submit the application (${res.status})`)
    }
  } catch (e) {
    redirect("/account/business?error=" + encodeURIComponent(errorMessage(e)))
  }
  revalidatePath("/account/business")
  redirect(withNotice("/account/business", "business-applied"))
}

export async function buyerLogout() {
  const jar = await cookies()
  await clearCarts()
  jar.delete(COOKIE.token)
  jar.delete("mp_buyer") // cookie from the earlier demo-buyer picker
  revalidatePath("/", "layout")
  redirect(withNotice("/", "signed-out"))
}

async function ensureCart(): Promise<string> {
  const ctx = await getContext()
  const sdk = await getSdk()
  if (ctx.cartId) {
    // Reuse the cart only if it still exists and hasn't been checked out.
    const existing = await sdk.store.cart
      .retrieve(ctx.cartId, { fields: "id,completed_at" }, await authHeaders())
      .then(({ cart }) => cart)
      .catch(() => null)
    if (existing && !existing.completed_at) return existing.id
  }
  const { cart } = await sdk.store.cart.create(
    {
      region_id: ctx.region.id,
      email: ctx.buyerEmail,
      metadata: { tenant: ctx.tenant.slug, channel: ctx.channel.code },
    },
    {},
    await authHeaders()
  )
  ;(await cookies()).set(COOKIE.cart(ctx.channel.code), cart.id, cookieOpts)
  return cart.id
}

export type CartActionResult = { ok: true; count: number } | { ok: false; error: string; signIn?: boolean }

const itemCount = (cart: { items?: { quantity: number }[] | null }) =>
  (cart.items ?? []).reduce((n, i) => n + i.quantity, 0)

/**
 * Called from the client add-to-cart button. Returns the new item count instead of
 * redirecting, so the catalog doesn't re-render and the header badge updates in place.
 */
export async function addToCartAction(variantId: string, quantity: number): Promise<CartActionResult> {
  const ctx = await getContext()
  if (!ctx.token) return { ok: false, error: "Sign in to add items to your cart", signIn: true }
  try {
    const sdk = await getSdk()
    const cartId = await ensureCart()
    // Only the variant and quantity are sent; Medusa prices the line server-side.
    const { cart } = await sdk.store.cart.createLineItem(
      cartId,
      { variant_id: variantId, quantity: Math.max(1, Math.floor(quantity) || 1) },
      { fields: "id,items.quantity" },
      await authHeaders()
    )
    return { ok: true, count: itemCount(cart) }
  } catch (e) {
    return { ok: false, error: errorMessage(e) }
  }
}

/** Quantity stepper / remove on the cart page. Quantity 0 removes the line. */
export async function updateLineAction(lineId: string, quantity: number): Promise<CartActionResult> {
  const ctx = await getContext()
  if (!ctx.cartId) return { ok: false, error: "Your cart has expired. Add the items again." }
  try {
    const sdk = await getSdk()
    const headers = await authHeaders()
    if (quantity <= 0) {
      await sdk.store.cart.deleteLineItem(ctx.cartId, lineId, {}, headers)
    } else {
      await sdk.store.cart.updateLineItem(ctx.cartId, lineId, { quantity }, {}, headers)
    }
    const { cart } = await sdk.store.cart.retrieve(ctx.cartId, { fields: "id,items.quantity" }, headers)
    revalidatePath("/cart")
    return { ok: true, count: itemCount(cart) }
  } catch (e) {
    return { ok: false, error: errorMessage(e) }
  }
}

/** Checkout step 1: saves the shipping address on the cart, then shows the payment step. */
export async function saveShippingAddress(formData: FormData) {
  const ctx = await getContext()
  if (!ctx.cartId || !ctx.token) redirect("/cart")
  // The cart is in the storefront's region, so the address is in that region's country.
  const DEMO_ADDRESS = demoAddress(ctx.region?.countries?.[0]?.iso_2)
  try {
    const sdk = await getSdk()
    const address = {
      first_name: text(formData, "first_name"),
      last_name: text(formData, "last_name"),
      company: text(formData, "company"),
      address_1: text(formData, "address_1") || DEMO_ADDRESS.address_1,
      city: text(formData, "city") || DEMO_ADDRESS.city,
      province: text(formData, "province") || DEMO_ADDRESS.province,
      postal_code: text(formData, "postal_code") || DEMO_ADDRESS.postal_code,
      country_code: DEMO_ADDRESS.country_code,
    }
    await sdk.store.cart.update(
      ctx.cartId,
      {
        email: ctx.buyerEmail,
        shipping_address: address,
        billing_address: address,
        metadata: { tenant: ctx.tenant.slug, channel: ctx.channel.code },
      },
      { fields: "id" },
      await authHeaders()
    )
  } catch (e) {
    redirect("/cart?error=" + encodeURIComponent(errorMessage(e)))
  }
  redirect("/cart?step=payment")
}

export type PayPalCapture = {
  paypal_order_id: string
  paypal_status?: string
  paypal_amount?: string
  paypal_currency?: string
  paypal_capture_id?: string
  payer_email?: string
}
type Payment = ({ method: "paypal" } & PayPalCapture) | { method: "invoice" } | { method: "cod" }

/** Checkout step 2: completes the cart through the marketplace checkout with the chosen payment. */
async function completeCheckout(payment: Payment): Promise<{ ok: true; orderId: string } | { ok: false; error: string }> {
  const ctx = await getContext()
  if (!ctx.cartId || !ctx.token) return { ok: false, error: "Your session has expired. Sign in again." }
  try {
    const sdk = await getSdk()
    const result = await sdk.client.fetch<{ order: { id: string } }>("/store/marketplace/checkout", {
      method: "POST",
      body: { cart_id: ctx.cartId, payment },
      headers: await authHeaders(),
    })
    ;(await cookies()).delete(COOKIE.cart(ctx.channel.code))
    revalidatePath("/", "layout")
    return { ok: true, orderId: result.order.id }
  } catch (e) {
    return { ok: false, error: errorMessage(e) }
  }
}

/** Called by the PayPal buttons after the buyer approved and the payment was captured. */
export async function payWithPayPal(capture: PayPalCapture) {
  return completeCheckout({ method: "paypal", ...capture })
}

/** "Pay by invoice" (verified business buyers): Medusa's system provider, nothing is charged now. */
export async function payByInvoice() {
  const result = await completeCheckout({ method: "invoice" })
  if (!result.ok) redirect("/cart?step=payment&error=" + encodeURIComponent(result.error))
  redirect(`/orders/${result.orderId}?placed=1`)
}

/** "Cash on delivery": authorised now, paid to the courier on delivery. Nothing is charged at checkout. */
export async function payByCod() {
  const result = await completeCheckout({ method: "cod" })
  if (!result.ok) redirect("/cart?step=payment&error=" + encodeURIComponent(result.error))
  redirect(`/orders/${result.orderId}?placed=1`)
}
