import type { Metadata } from "next"
import Link from "next/link"
import { ReactNode } from "react"
import { getStorefrontConfig } from "@/lib/medusa"
import { getVendor, VENDOR_STATUS_TEXT } from "@/lib/vendor"
import { vendorLogout } from "./actions"

export const dynamic = "force-dynamic"
export const metadata: Metadata = { title: "Vendor portal · Marketplace PoC" }

export default async function VendorLayout({ children }: { children: ReactNode }) {
  const vendor = await getVendor()
  // The storefront brand (NexaMart once seeded); the portal still renders if the bootstrap is unavailable.
  const brand = await getStorefrontConfig()
    .then((c) => (c.tenants.find((t) => t.is_default) ?? c.tenants[0])?.name)
    .catch(() => undefined)

  return (
    <div className="vendor-shell">
      <header className="vendor-header">
        <div className="wrap header-row">
          <Link href="/vendor" className="logo">
            <span className="logo-mark">VENDOR PORTAL</span>
            <span className="logo-sub">{brand ?? "Marketplace"} · sell to shoppers and businesses</span>
          </Link>
          <nav className="vendor-nav">
            {vendor ? (
              <>
                <Link href="/vendor/orders">Orders</Link>
                <Link href="/vendor/products">Products</Link>
                <Link href="/vendor/products/upload">Upload catalog</Link>
                <form action={vendorLogout}>
                  <button type="submit">Log out</button>
                </form>
              </>
            ) : (
              <>
                <Link href="/vendor">Log in</Link>
                <Link href="/vendor/register">Register</Link>
              </>
            )}
            <Link href="/">← Storefront</Link>
          </nav>
        </div>
      </header>
      <main className="wrap">
        {vendor && (
          <div className={`notice ${vendor.status === "active" ? "ok" : vendor.status === "rejected" ? "error" : ""}`}>
            <div className="status-strip">
              <strong>{vendor.name}</strong>
              <span className={`status ${vendor.status}`}>{vendor.status === "onboarding" ? "pending review" : vendor.status}</span>
              <span>{VENDOR_STATUS_TEXT[vendor.status]}</span>
              {vendor.review_note && <span>Note from the marketplace: {vendor.review_note}</span>}
            </div>
          </div>
        )}
        {children}
      </main>
      <footer className="wrap footer">Vendor portal powered by Medusa (vendor login, orders and catalog via the marketplace module).</footer>
    </div>
  )
}
