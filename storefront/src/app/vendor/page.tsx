import Link from "next/link"
import { redirect } from "next/navigation"
import { DEMO_VENDORS } from "@/lib/demo-buyers"
import { demoMode } from "@/lib/demo-mode"
import { getVendor } from "@/lib/vendor"
import { vendorLogin } from "./actions"
import { SubmitButton } from "@/components/submit-button"

export default async function VendorLoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (await getVendor()) redirect("/vendor/orders")
  const { error } = await searchParams

  return (
    <div className="auth-card">
      <section className="panel">
        <h1>Vendor log in</h1>
        <p className="sub">See the orders routed to you, accept or reject them against your stock, and manage your catalog.</p>
        {error && <div className="notice error">{error}</div>}
        <form action={vendorLogin}>
          <label className="field">Email<input name="email" type="email" required autoComplete="username" /></label>
          <label className="field">Password<input name="password" type="password" required autoComplete="current-password" /></label>
          <SubmitButton className="btn big" pendingText="Logging in…">Log in</SubmitButton>
        </form>
        <p className="hint" style={{ marginTop: 12 }}>
          New supplier? <Link href="/vendor/register">Register as a vendor</Link>. The marketplace reviews every application.
        </p>
      </section>
      {demoMode() && (
        <section className="panel" data-testid="demo-logins">
          <h2>Demo vendor logins</h2>
          <p className="hint">Synthetic accounts created by the seed (local demo only).</p>
          <ul className="hint">
            {DEMO_VENDORS.map((v) => (
              <li key={v.email}>
                <strong>{v.label}</strong>: <code>{v.email}</code> / <code>{v.password}</code>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
