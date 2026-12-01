"use server"

import { revalidatePath } from "next/cache"
import { FieldErrors, validateAddress, validateProfile } from "@/lib/account-validation"
import { authHeaders, getContext, getSdk } from "@/lib/medusa"

/*
 * Account forms (profile and address book) on Medusa's Store customer APIs, for useActionState: each returns field
 * errors to show inline, or ok with a message for the toast.
 */

/** `values` echoes the submitted fields after a failure, so the form (which React resets after submitting) keeps them. */
export type FormState = { ok: boolean; message?: string; errors?: FieldErrors; at?: number; values?: Record<string, string> }

const failed = (e: unknown): FormState => ({ ok: false, message: e instanceof Error ? e.message : String(e), at: Date.now() })
const entries = (f: FormData) => Object.fromEntries([...f.entries()].map(([k, v]) => [k, String(v)]))

async function signedIn() {
  const { token } = await getContext()
  return Boolean(token)
}

export async function updateProfileAction(_: FormState, formData: FormData): Promise<FormState> {
  if (!(await signedIn())) return { ok: false, message: "Your session has expired. Sign in again." }
  const values = entries(formData)
  const parsed = validateProfile(values)
  if (!parsed.ok) return { ok: false, errors: parsed.errors, at: Date.now(), values }
  try {
    const sdk = await getSdk()
    await sdk.store.customer.update(parsed.value, { fields: "id" }, await authHeaders())
  } catch (e) {
    return { ...failed(e), values }
  }
  revalidatePath("/", "layout")
  return { ok: true, message: "Profile saved", at: Date.now() }
}

/** Creates an address, or updates the one named by the form's `id`. */
export async function saveAddressAction(_: FormState, formData: FormData): Promise<FormState> {
  if (!(await signedIn())) return { ok: false, message: "Your session has expired. Sign in again." }
  const values = entries(formData)
  const parsed = validateAddress(values)
  if (!parsed.ok) return { ok: false, errors: parsed.errors, at: Date.now(), values }
  const id = String(formData.get("id") ?? "")
  try {
    const sdk = await getSdk()
    const headers = await authHeaders()
    if (id) await sdk.store.customer.updateAddress(id, parsed.value, { fields: "id" }, headers)
    else await sdk.store.customer.createAddress(parsed.value, { fields: "id" }, headers)
  } catch (e) {
    return { ...failed(e), values }
  }
  revalidatePath("/account", "layout")
  revalidatePath("/cart")
  return { ok: true, message: id ? "Address updated" : "Address added", at: Date.now() }
}

export async function deleteAddressAction(id: string): Promise<FormState> {
  if (!(await signedIn())) return { ok: false, message: "Your session has expired. Sign in again." }
  try {
    const sdk = await getSdk()
    await sdk.store.customer.deleteAddress(id, await authHeaders())
  } catch (e) {
    return failed(e)
  }
  revalidatePath("/account", "layout")
  return { ok: true, message: "Address deleted" }
}

export async function setDefaultAddressAction(id: string): Promise<FormState> {
  if (!(await signedIn())) return { ok: false, message: "Your session has expired. Sign in again." }
  try {
    const sdk = await getSdk()
    await sdk.store.customer.updateAddress(id, { is_default_shipping: true }, { fields: "id" }, await authHeaders())
  } catch (e) {
    return failed(e)
  }
  revalidatePath("/account", "layout")
  revalidatePath("/cart")
  return { ok: true, message: "Default address updated" }
}
