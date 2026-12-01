import Link from "next/link"
import { redirect } from "next/navigation"
import { getVendor } from "@/lib/vendor"
import { vendorRegister } from "../actions"
import { SubmitButton } from "@/components/submit-button"

export default async function VendorRegisterPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await getVendor()) redirect("/vendor/orders")
  const { error } = await searchParams

  return (
    <div className="auth-card">
      <section className="panel">
        <h1>Register as a vendor</h1>
        <p className="sub">
          Create your vendor account, then upload your catalog. Your products go live once the marketplace approves your
          application.
        </p>
        {error && <div className="notice error">{error}</div>}
        <form action={vendorRegister}>
          <label className="field">Company name<input name="name" required minLength={2} maxLength={120} /></label>
          <label className="field">Contact person<input name="contact_name" required minLength={2} maxLength={120} /></label>
          <label className="field">Work email (your login)<input name="email" type="email" required autoComplete="username" /></label>
          <label className="field">Password (8+ characters)<input name="password" type="password" required minLength={8} autoComplete="new-password" /></label>
          <label className="field">Phone (optional)<input name="phone" maxLength={40} /></label>
          <label className="field">What do you supply? (optional)<textarea name="description" rows={3} maxLength={1000} /></label>
          <SubmitButton className="btn big" pendingText="Creating your account…">Create vendor account</SubmitButton>
        </form>
        <p className="hint" style={{ marginTop: 12 }}>
          Already registered? <Link href="/vendor">Log in</Link>. Demo only: use a made-up <code>.example</code> email.
        </p>
      </section>
    </div>
  )
}
