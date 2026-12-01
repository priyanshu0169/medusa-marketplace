import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { Address, AddressBook } from "@/components/shop/account-forms"
import { INDIAN_STATES } from "@/lib/india"
import { authHeaders, getContext, getSdk } from "@/lib/medusa"

export const metadata: Metadata = { title: "Addresses" }

export default async function AddressesPage() {
  const { customer } = await getContext()
  if (!customer) redirect("/login?returnTo=/account/addresses")
  const sdk = await getSdk()
  const { addresses } = await sdk.store.customer.listAddress({ limit: 50 }, await authHeaders())
  const list: Address[] = addresses
    .map((a) => ({
      id: a.id,
      first_name: a.first_name ?? null,
      last_name: a.last_name ?? null,
      company: a.company ?? null,
      address_1: a.address_1 ?? null,
      address_2: a.address_2 ?? null,
      city: a.city ?? null,
      province: a.province ?? null,
      postal_code: a.postal_code ?? null,
      phone: a.phone ?? null,
      is_default_shipping: Boolean(a.is_default_shipping),
    }))
    .sort((a, b) => Number(b.is_default_shipping) - Number(a.is_default_shipping))
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold sm:text-3xl">Addresses</h1>
        <p className="mt-1 text-sm text-slate-600">Your default address is filled in at checkout.</p>
      </div>
      <AddressBook addresses={list} states={INDIAN_STATES} />
    </div>
  )
}
