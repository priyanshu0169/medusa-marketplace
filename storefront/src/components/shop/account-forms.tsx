"use client"

import { Loader2, MapPin, Pencil, Plus, Star, Trash2 } from "lucide-react"
import { useActionState, useEffect, useState, useTransition } from "react"
import { deleteAddressAction, FormState, saveAddressAction, setDefaultAddressAction, updateProfileAction } from "@/app/account-actions"
import { Button } from "@/components/ui/button"
import { Badge, Field, inputClass } from "@/components/ui/primitives"
import { cn } from "@/lib/cn"
import { toast } from "@/lib/ui-store"

const INITIAL: FormState = { ok: false }

/** Shows a toast once per action result. */
function useResultToast(state: FormState, onOk?: () => void) {
  useEffect(() => {
    if (!state.at) return
    if (state.ok) {
      toast.success(state.message ?? "Saved")
      onOk?.()
    } else if (state.message) toast.error("Couldn't save", state.message)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.at])
}

const input = (error?: string) => cn(inputClass, error && "border-red-500")

export function ProfileForm({ customer }: { customer: { email: string; first_name: string | null; last_name: string | null; phone: string | null; company_name: string | null } }) {
  const [state, action, pending] = useActionState(updateProfileAction, INITIAL)
  useResultToast(state)
  const e = state.errors ?? {}
  const v = state.values ?? {}
  return (
    // Remounted after each result so the echoed values (including the select) become the defaults again.
    <form key={state.at ?? 0} action={action} className="grid gap-4 sm:grid-cols-2" noValidate data-testid="profile-form">
      <Field label="First name" error={e.first_name}>
        <input className={input(e.first_name)} name="first_name" defaultValue={v.first_name ?? customer.first_name ?? ""} autoComplete="given-name" aria-invalid={!!e.first_name} />
      </Field>
      <Field label="Last name" error={e.last_name}>
        <input className={input(e.last_name)} name="last_name" defaultValue={v.last_name ?? customer.last_name ?? ""} autoComplete="family-name" aria-invalid={!!e.last_name} />
      </Field>
      <Field label="Email" hint="Your sign-in email can't be changed here.">
        <input className={cn(inputClass, "bg-slate-50 text-slate-500")} value={customer.email} disabled readOnly />
      </Field>
      <Field label="Mobile number" error={e.phone} hint="Indian mobile, e.g. +91 98765 43210">
        <input className={input(e.phone)} name="phone" type="tel" inputMode="tel" defaultValue={v.phone ?? customer.phone ?? ""} autoComplete="tel" placeholder="+91 98765 43210" aria-invalid={!!e.phone} />
      </Field>
      <Field label="Company (optional)" className="sm:col-span-2">
        <input className={inputClass} name="company_name" defaultValue={v.company_name ?? customer.company_name ?? ""} autoComplete="organization" />
      </Field>
      <div className="sm:col-span-2">
        <Button type="submit" disabled={pending}>{pending && <Loader2 className="animate-spin" aria-hidden />} Save profile</Button>
      </div>
    </form>
  )
}

export type Address = {
  id: string
  first_name: string | null
  last_name: string | null
  company: string | null
  address_1: string | null
  address_2: string | null
  city: string | null
  province: string | null
  postal_code: string | null
  phone: string | null
  is_default_shipping: boolean
}

function AddressForm({ address, states, onDone, first }: { address?: Address; states: Array<{ code: string; name: string }>; onDone: () => void; first: boolean }) {
  const [state, action, pending] = useActionState(saveAddressAction, INITIAL)
  useResultToast(state, onDone)
  const e = state.errors ?? {}
  const v = state.values ?? {}
  return (
    <form key={state.at ?? 0} action={action} className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-2" noValidate data-testid="address-form">
      <h2 className="text-lg font-semibold sm:col-span-2">{address ? "Edit address" : "Add a new address"}</h2>
      {address && <input type="hidden" name="id" value={address.id} />}
      <Field label="First name" error={e.first_name}><input className={input(e.first_name)} name="first_name" defaultValue={v.first_name ?? address?.first_name ?? ""} autoComplete="given-name" aria-invalid={!!e.first_name} /></Field>
      <Field label="Last name" error={e.last_name}><input className={input(e.last_name)} name="last_name" defaultValue={v.last_name ?? address?.last_name ?? ""} autoComplete="family-name" aria-invalid={!!e.last_name} /></Field>
      <Field label="Mobile number" error={e.phone}><input className={input(e.phone)} name="phone" type="tel" inputMode="tel" defaultValue={v.phone ?? address?.phone ?? ""} placeholder="+91 98765 43210" autoComplete="tel" aria-invalid={!!e.phone} /></Field>
      <Field label="Company (optional)"><input className={inputClass} name="company" defaultValue={v.company ?? address?.company ?? ""} autoComplete="organization" /></Field>
      <Field label="Flat, house no., building, street" error={e.address_1} className="sm:col-span-2"><input className={input(e.address_1)} name="address_1" defaultValue={v.address_1 ?? address?.address_1 ?? ""} autoComplete="address-line1" aria-invalid={!!e.address_1} /></Field>
      <Field label="Area, landmark (optional)" className="sm:col-span-2"><input className={inputClass} name="address_2" defaultValue={v.address_2 ?? address?.address_2 ?? ""} autoComplete="address-line2" /></Field>
      <Field label="City" error={e.city}><input className={input(e.city)} name="city" defaultValue={v.city ?? address?.city ?? ""} autoComplete="address-level2" aria-invalid={!!e.city} /></Field>
      <Field label="State" error={e.province}>
        <select className={input(e.province)} name="province" defaultValue={v.province ?? address?.province?.toUpperCase() ?? ""} autoComplete="address-level1" aria-invalid={!!e.province}>
          <option value="" disabled>Choose a state</option>
          {states.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}
        </select>
      </Field>
      <Field label="PIN code" error={e.postal_code}><input className={input(e.postal_code)} name="postal_code" inputMode="numeric" maxLength={6} defaultValue={v.postal_code ?? address?.postal_code ?? ""} autoComplete="postal-code" aria-invalid={!!e.postal_code} /></Field>
      <Field label="Country"><input className={cn(inputClass, "bg-slate-50 text-slate-500")} value="India" disabled readOnly /></Field>
      <label className="flex items-center gap-2 text-sm sm:col-span-2">
        <input type="checkbox" name="is_default_shipping" defaultChecked={state.values ? state.values.is_default_shipping === "on" : address?.is_default_shipping ?? first} className="size-4 accent-[var(--brand)]" />
        Use as my default delivery address
      </label>
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" disabled={pending}>{pending && <Loader2 className="animate-spin" aria-hidden />} {address ? "Save address" : "Add address"}</Button>
        <Button variant="ghost" onClick={onDone}>Cancel</Button>
      </div>
    </form>
  )
}

/** Address book: list with default badge, add, edit, delete and set default. */
export function AddressBook({ addresses, states }: { addresses: Address[]; states: Array<{ code: string; name: string }> }) {
  const [editing, setEditing] = useState<string | "new" | null>(addresses.length ? null : "new")
  const [pending, start] = useTransition()
  const stateName = (code: string | null) => states.find((s) => s.code === code?.toUpperCase())?.name ?? code ?? ""

  const run = (fn: () => Promise<FormState>) =>
    start(async () => {
      const r = await fn()
      if (r.ok) toast.success(r.message ?? "Saved")
      else toast.error("Something went wrong", r.message)
    })

  return (
    <div className="space-y-4">
      {editing === "new" ? (
        <AddressForm states={states} onDone={() => setEditing(null)} first={!addresses.length} />
      ) : (
        <Button variant="secondary" onClick={() => setEditing("new")} data-testid="add-address"><Plus aria-hidden /> Add a new address</Button>
      )}
      <ul className="grid gap-4 md:grid-cols-2" data-testid="address-list">
        {addresses.map((a) =>
          editing === a.id ? (
            <li key={a.id} className="md:col-span-2"><AddressForm address={a} states={states} onDone={() => setEditing(null)} first={false} /></li>
          ) : (
            <li key={a.id} className={cn("flex flex-col gap-3 rounded-2xl border bg-white p-5 text-sm", a.is_default_shipping ? "border-brand-300 ring-1 ring-brand-200" : "border-slate-200")} data-testid="address-card">
              <div className="flex items-start justify-between gap-2">
                <strong className="flex items-center gap-2"><MapPin className="size-4 text-slate-400" aria-hidden /> {[a.first_name, a.last_name].filter(Boolean).join(" ")}</strong>
                {a.is_default_shipping && <Badge tone="brand" data-testid="default-badge">Default</Badge>}
              </div>
              <p className="leading-6 text-slate-600">
                {a.company && <>{a.company}<br /></>}
                {a.address_1}{a.address_2 ? `, ${a.address_2}` : ""}<br />
                {a.city}, {stateName(a.province)} {a.postal_code}<br />
                {a.phone && <span className="text-slate-500">Mobile {a.phone}</span>}
              </p>
              <div className="mt-auto flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                <Button variant="ghost" size="sm" onClick={() => setEditing(a.id)}><Pencil aria-hidden /> Edit</Button>
                {!a.is_default_shipping && (
                  <Button variant="ghost" size="sm" disabled={pending} onClick={() => run(() => setDefaultAddressAction(a.id))}><Star aria-hidden /> Set as default</Button>
                )}
                <Button variant="ghost" size="sm" className="text-red-600 hover:bg-red-50" disabled={pending} onClick={() => window.confirm("Delete this address?") && run(() => deleteAddressAction(a.id))}>
                  <Trash2 aria-hidden /> Delete
                </Button>
              </div>
            </li>
          )
        )}
      </ul>
    </div>
  )
}
