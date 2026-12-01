import Link from "next/link"
import { redirect } from "next/navigation"
import { BACKEND_URL, getStorefrontConfig, money } from "@/lib/medusa"
import { getVendor, vendorFetch, VendorProduct } from "@/lib/vendor"
import { addProduct, resubmitProduct, updateProduct } from "../actions"
import { SubmitButton } from "@/components/submit-button"

type CategoryNode = { name: string; handle: string; children: CategoryNode[] }

const MODERATION_LABEL: Record<string, string> = {
  draft: "Draft",
  pending: "Waiting for review",
  approved: "Approved · listed",
  rejected: "Rejected",
  changes_requested: "Changes requested",
}

/** Categories as "Parent › Child" options; an empty list if the catalog API isn't reachable. */
async function categoryOptions(): Promise<{ handle: string; label: string }[]> {
  try {
    const config = await getStorefrontConfig()
    const key = config.channels[0]?.publishable_key
    if (!key) return []
    const res = await fetch(`${BACKEND_URL}/store/marketplace/categories`, { headers: { "x-publishable-api-key": key }, cache: "no-store" })
    if (!res.ok) return []
    const { categories } = (await res.json()) as { categories: CategoryNode[] }
    const out: { handle: string; label: string }[] = []
    const walk = (nodes: CategoryNode[], path: string[]) =>
      nodes.forEach((n) => {
        out.push({ handle: n.handle, label: [...path, n.name].join(" › ") })
        walk(n.children, [...path, n.name])
      })
    walk(categories, [])
    return out
  } catch {
    return []
  }
}

export default async function VendorProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ added?: string; uploaded?: string; saved?: string; resubmitted?: string; error?: string }>
}) {
  const vendor = await getVendor()
  if (!vendor) redirect("/vendor")
  const { added, uploaded, saved, resubmitted, error } = await searchParams
  const [{ products }, categories] = await Promise.all([
    vendorFetch<{ products: VendorProduct[] }>("/vendors/me/products"),
    categoryOptions(),
  ])
  const locked = !["active", "onboarding"].includes(vendor.status)

  return (
    <>
      <div className="panel-head">
        <div>
          <h1>Products</h1>
          <p className="sub">
            {products.length} product{products.length === 1 ? "" : "s"}. You set the selling price (GST included); the
            marketplace keeps an illustrative 10% commission on it.
          </p>
        </div>
        {!locked && <Link href="/vendor/products/upload" className="btn">Upload a CSV catalog</Link>}
      </div>
      {uploaded && <div className="notice ok">{uploaded} product(s) uploaded. They are listed once approved.</div>}
      {added && <div className="notice ok">Product added. It is listed once approved.</div>}
      {saved && <div className="notice ok">Changes saved.</div>}
      {resubmitted && <div className="notice ok">Sent for review.</div>}
      {error && <div className="notice error">{error}</div>}
      {locked && <div className="notice error">Your account is {vendor.status}; the catalog is locked.</div>}
      {vendor.status === "onboarding" && products.length > 0 && (
        <div className="notice">These products wait for review. They are listed when the marketplace approves you.</div>
      )}

      <section className="panel">
        {products.length === 0 ? (
          <div className="empty">No products yet. Upload a CSV or add one below.</div>
        ) : (
          <div className="table-scroll">
            <table data-testid="vendor-products">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Review</th>
                  <th className="num">Price</th>
                  <th className="num">In stock</th>
                  <th className="num">Held at checkout</th>
                  <th>Edit</th>
                </tr>
              </thead>
              <tbody>
                {products.map((p) => (
                  <tr key={p.offer_id}>
                    <td>
                      {p.title}
                      <div className="hint mono">
                        {p.vendor_sku} · {[p.category, p.brand].filter(Boolean).join(" · ") || "no category"} · {p.channels.join(", ")}
                      </div>
                    </td>
                    <td>
                      <span className={`status ${p.moderation_status ?? p.product_status}`}>
                        {p.moderation_status ? MODERATION_LABEL[p.moderation_status] : p.product_status}
                      </span>
                      {p.moderation_reason && ["rejected", "changes_requested"].includes(p.moderation_status ?? "") && (
                        <div className="hint">Reason: {p.moderation_reason}</div>
                      )}
                      {!locked && ["draft", "rejected", "changes_requested"].includes(p.moderation_status ?? "") && (
                        <form action={resubmitProduct}>
                          <input type="hidden" name="offer_id" value={p.offer_id} />
                          <SubmitButton pendingText="Sending…">Submit for review</SubmitButton>
                        </form>
                      )}
                    </td>
                    <td className="num">{money(p.buyer_price, p.currency_code ?? "inr")}</td>
                    <td className="num">{p.in_stock ?? "—"}</td>
                    <td className="num">{p.reserved ?? "—"}</td>
                    <td>
                      {locked ? (
                        "—"
                      ) : (
                        <details className="edit-row">
                          <summary>Edit</summary>
                          <form action={updateProduct}>
                            <input type="hidden" name="offer_id" value={p.offer_id} />
                            <label className="field">Name<input name="title" defaultValue={p.title} required minLength={2} /></label>
                            <label className="field">Price (₹, GST incl.)<input name="price" type="number" step="0.01" min="0.01" defaultValue={p.buyer_price} required /></label>
                            <label className="field">In stock<input name="stock" type="number" min="0" step="1" defaultValue={p.in_stock ?? 0} required /></label>
                            <p className="hint">Changing the name of an approved product sends it back for review.</p>
                            <SubmitButton pendingText="Saving…">Save</SubmitButton>
                          </form>
                        </details>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {!locked && (
        <section className="panel">
          <h2>Add a product</h2>
          <form action={addProduct} className="form-grid">
            <label className="field full">Product name<input name="title" required minLength={2} maxLength={160} /></label>
            <label className="field full">Description<textarea name="description" rows={2} maxLength={1000} /></label>
            <label className="field">Your SKU<input name="vendor_sku" required pattern="[A-Za-z0-9._\-]+" maxLength={60} /></label>
            <label className="field">Price (₹, GST incl.)<input name="price" type="number" step="0.01" min="0.01" required /></label>
            <label className="field">In stock<input name="stock" type="number" min="0" step="1" defaultValue={0} required /></label>
            <label className="field">
              Category
              <select name="category_handle" defaultValue="">
                <option value="">No category</option>
                {categories.map((c) => (
                  <option key={c.handle} value={c.handle}>{c.label}</option>
                ))}
              </select>
            </label>
            <label className="field">Brand (slug, optional)<input name="brand_slug" pattern="[a-z0-9\-]*" maxLength={120} placeholder="e.g. asus" /></label>
            <label className="field full">
              Specifications (one per line, key = value)
              <textarea name="specs" rows={3} maxLength={2000} placeholder={"ram_gb = 16\nprocessor = Intel Core i5"} />
            </label>
            <label className="field" style={{ alignSelf: "end" }}>
              <span><input name="consumer" type="checkbox" /> Also sell to consumers (B2C)</span>
            </label>
            <SubmitButton className="btn full" pendingText="Adding…">Add product</SubmitButton>
          </form>
          <p className="hint">
            The category decides which specifications are required. Products without your own photo get a generated image.
          </p>
        </section>
      )}
    </>
  )
}
