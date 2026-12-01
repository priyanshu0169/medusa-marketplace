import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { ProfileForm } from "@/components/shop/account-forms"
import { getContext } from "@/lib/medusa"

export const metadata: Metadata = { title: "Profile" }

export default async function ProfilePage() {
  const { customer } = await getContext()
  if (!customer) redirect("/login?returnTo=/account/profile")
  return (
    <div className="max-w-2xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold sm:text-3xl">Profile</h1>
        <p className="mt-1 text-sm text-slate-600">Your name and contact details for orders and invoices.</p>
      </div>
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <ProfileForm customer={customer} />
      </div>
    </div>
  )
}
