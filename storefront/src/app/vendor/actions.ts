"use server"

import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { revalidatePath } from "next/cache"
import { BACKEND_URL } from "@/lib/medusa"
import { BackendError, VENDOR_COOKIE, vendorFetch } from "@/lib/vendor"
import { parseSpecLines } from "@/lib/catalog-input"

// Secure in production builds; browsers also accept Secure cookies on http://localhost, so local demos still work.
const cookieOpts = { httpOnly: true, sameSite: "lax" as const, path: "/", secure: process.env.NODE_ENV === "production" }
const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim()
const backTo = (path: string, error: unknown) =>
  redirect(`${path}${path.includes("?") ? "&" : "?"}error=${encodeURIComponent((error as Error)?.message ?? String(error))}`)

/** Medusa auth for the custom "vendor" actor type: POST /auth/vendor/emailpass[/register]. */
async function vendorAuth(email: string, password: string, register = false) {
  const res = await fetch(`${BACKEND_URL}/auth/vendor/emailpass${register ? "/register" : ""}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
    cache: "no-store",
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || !data.token) {
    throw new BackendError(
      register
        ? data?.message ?? "Could not create the login"
        : "Email or password is incorrect",
      res.status
    )
  }
  return data.token as string
}

export async function vendorLogin(formData: FormData) {
  try {
    const token = await vendorAuth(text(formData, "email").toLowerCase(), String(formData.get("password") ?? ""))
    // A login that never finished registration has no vendor yet.
    await vendorFetch("/vendors/me", { token })
    ;(await cookies()).set(VENDOR_COOKIE, token, cookieOpts)
  } catch (e) {
    backTo("/vendor", e instanceof BackendError && e.status === 401 ? new Error("This login has no vendor account. Register first.") : e)
  }
  redirect("/vendor/orders")
}

export async function vendorLogout() {
  ;(await cookies()).delete(VENDOR_COOKIE)
  redirect("/vendor")
}

/** Self-service onboarding: create the login, create the vendor, then sign in. */
export async function vendorRegister(formData: FormData) {
  const email = text(formData, "email").toLowerCase()
  const password = String(formData.get("password") ?? "")
  try {
    if (password.length < 8) throw new Error("Use a password of at least 8 characters")
    // If an earlier attempt created the login but not the vendor, reuse that login.
    const registrationToken = await vendorAuth(email, password, true).catch(() => vendorAuth(email, password))
    await vendorFetch("/vendors", {
      method: "POST",
      token: registrationToken,
      body: {
        name: text(formData, "name"),
        contact_name: text(formData, "contact_name"),
        email,
        phone: text(formData, "phone") || null,
        description: text(formData, "description") || null,
      },
    })
    // The registration token predates the vendor; log in again for a token carrying the vendor id.
    ;(await cookies()).set(VENDOR_COOKIE, await vendorAuth(email, password), cookieOpts)
  } catch (e) {
    backTo("/vendor/register", e)
  }
  redirect("/vendor/products/upload?welcome=1")
}

export async function decideSuborder(formData: FormData) {
  const id = text(formData, "suborder_id")
  const decision = text(formData, "decision")
  try {
    await vendorFetch(`/vendors/me/suborders/${id}/decision`, {
      method: "POST",
      body: { decision, reason: text(formData, "reason") || undefined },
    })
  } catch (e) {
    backTo("/vendor/orders", e)
  }
  revalidatePath("/vendor/orders")
  redirect(`/vendor/orders?done=${decision === "accept" ? "accepted" : "rejected"}`)
}

/** Specifications typed as "key = value" lines; the backend checks them against the category. */
function specsFromForm(f: FormData) {
  const { values, errors } = parseSpecLines(text(f, "specs"))
  if (errors.length) throw new Error(errors.join(". "))
  return values
}

const productFromForm = (f: FormData) => ({
  title: text(f, "title"),
  description: text(f, "description") || null,
  vendor_sku: text(f, "vendor_sku"),
  price: Number(text(f, "price")),
  stock: Number(text(f, "stock")),
  consumer: f.get("consumer") === "on",
  category_handle: text(f, "category_handle") || null,
  brand_slug: text(f, "brand_slug") || null,
  attributes: specsFromForm(f),
})

export async function addProduct(formData: FormData) {
  try {
    const product = productFromForm(formData)
    await vendorFetch("/vendors/me/products", { method: "POST", body: { products: [product] } })
  } catch (e) {
    backTo("/vendor/products", e)
  }
  revalidatePath("/vendor/products")
  redirect("/vendor/products?added=1")
}

/** CSV upload: rows were parsed and checked in the browser; the backend validates again. */
export async function uploadCatalog(formData: FormData) {
  let count = 0
  try {
    const products = JSON.parse(String(formData.get("rows") ?? "[]"))
    count = products.length
    await vendorFetch("/vendors/me/products", { method: "POST", body: { products } })
  } catch (e) {
    backTo("/vendor/products/upload", e)
  }
  revalidatePath("/vendor/products")
  redirect(`/vendor/products?uploaded=${count}`)
}

export async function updateProduct(formData: FormData) {
  const offerId = text(formData, "offer_id")
  try {
    await vendorFetch(`/vendors/me/products/${offerId}`, {
      method: "POST",
      body: {
        title: text(formData, "title") || undefined,
        price: Number(text(formData, "price")) || undefined,
        stock: text(formData, "stock") === "" ? undefined : Number(text(formData, "stock")),
      },
    })
  } catch (e) {
    backTo("/vendor/products", e)
  }
  revalidatePath("/vendor/products")
  redirect("/vendor/products?saved=1")
}

/** Send a draft, rejected or changes-requested product back for review. */
export async function resubmitProduct(formData: FormData) {
  try {
    await vendorFetch(`/vendors/me/products/${text(formData, "offer_id")}/submit`, { method: "POST", body: {} })
  } catch (e) {
    backTo("/vendor/products", e)
  }
  revalidatePath("/vendor/products")
  redirect("/vendor/products?resubmitted=1")
}
