import Link from "next/link"
import { redirect } from "next/navigation"
import { money } from "@/lib/medusa"
import { getVendor, vendorFetch, VendorSuborder } from "@/lib/vendor"
import { decideSuborder } from "../actions"
import { SubmitButton } from "@/components/submit-button"

const STATUS_TEXT: Record<VendorSuborder["status"], string> = {
  pending: "Waiting for your decision",
  accepted: "Accepted",
  rejected: "Rejected",
  needs_review: "Needs review",
}

export default async function VendorOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ show?: string; done?: string; error?: string }>
}) {
  const vendor = await getVendor()
  if (!vendor) redirect("/vendor")
  const { show, done, error } = await searchParams
  const { suborders } = await vendorFetch<{ suborders: VendorSuborder[] }>("/vendors/me/suborders")
  const pending = suborders.filter((s) => s.status === "pending")
  const list = show === "all" ? suborders : pending

  return (
    <>
      <h1>Orders</h1>
      <p className="sub">
        Each order here is your part of a buyer&apos;s marketplace order. Check your stock, then accept or reject it.
        Accepting deducts the stock; rejecting releases the units held at checkout.
      </p>
      {done && <div className="notice ok">Order {done}. The buyer and the marketplace see the new status straight away.</div>}
      {error && <div className="notice error">{error}</div>}

      <div className="tabs">
        <Link href="/vendor/orders" className={`chip ${show !== "all" ? "on" : ""}`}>Waiting for you ({pending.length})</Link>
        <Link href="/vendor/orders?show=all" className={`chip ${show === "all" ? "on" : ""}`}>All orders ({suborders.length})</Link>
      </div>

      {vendor.status !== "active" && (
        <div className="notice">Orders appear here once your application is approved and buyers order your products.</div>
      )}
      {list.length === 0 && <div className="empty">{show === "all" ? "No orders yet." : "Nothing waiting for you."}</div>}

      {list.map((s) => (
        <section className="panel" key={s.id} data-testid="vendor-suborder">
          <div className="panel-head">
            <div>
              <h2>
                {s.reference}{" "}
                <span className="hint">· marketplace order #{s.order_display_id} · {new Date(s.created_at).toLocaleString()}</span>
              </h2>
              {s.ship_to && (
                <div className="hint">
                  Ship to: {[s.ship_to.first_name, s.ship_to.last_name].filter(Boolean).join(" ")}
                  {s.ship_to.company ? `, ${s.ship_to.company}` : ""}, {s.ship_to.address_1}, {s.ship_to.city}{" "}
                  {s.ship_to.province} {s.ship_to.postal_code}
                </div>
              )}
            </div>
            <span className={`status ${s.status}`} data-testid="vendor-suborder-status">{STATUS_TEXT[s.status]}</span>
          </div>

          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Item</th>
                  <th className="num">Ordered</th>
                  <th className="num">In stock</th>
                  <th className="num">Your payout</th>
                </tr>
              </thead>
              <tbody>
                {s.items.map((i) => {
                  const short = i.in_stock === null || i.in_stock < i.quantity
                  return (
                    <tr key={i.vendor_sku}>
                      <td>{i.product_title}<div className="hint mono">{i.vendor_sku}</div></td>
                      <td className="num">{i.quantity}</td>
                      <td className={`num ${s.status === "pending" ? (short ? "short" : "ok-text") : ""}`}>
                        {i.in_stock ?? "—"}{s.status === "pending" && short ? " (short)" : ""}
                      </td>
                      <td className="num">{money(i.vendor_payout, s.currency_code ?? "usd")}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <div className="summary-row"><span>Total payout to you (illustrative)</span><strong>{money(s.vendor_payout, s.currency_code ?? "usd")}</strong></div>

          {s.status === "pending" ? (
            <>
              {!s.can_accept && (
                <div className="notice error">
                  Not enough stock to accept:{" "}
                  {s.shortages.map((x) => `${x.vendor_sku} (ordered ${x.ordered}, in stock ${x.in_stock})`).join(", ")}.
                  Reject the order, or <Link href="/vendor/products">update your stock</Link> first.
                </div>
              )}
              <div className="decision-row">
                <form action={decideSuborder}>
                  <input type="hidden" name="suborder_id" value={s.id} />
                  <input type="hidden" name="decision" value="accept" />
                  <SubmitButton disabled={!s.can_accept} pendingText="Accepting…">Accept order</SubmitButton>
                </form>
                <form action={decideSuborder} className="decision-row" style={{ marginTop: 0, flex: 1 }}>
                  <input type="hidden" name="suborder_id" value={s.id} />
                  <input type="hidden" name="decision" value="reject" />
                  <input name="reason" required minLength={3} maxLength={500} placeholder="Reason for rejecting (shown to the marketplace)" aria-label="Reason for rejecting" />
                  <SubmitButton className="btn danger" pendingText="Rejecting…">Reject order</SubmitButton>
                </form>
              </div>
            </>
          ) : (
            <div className="hint" style={{ marginTop: 8 }}>
              {s.status_message}
              {s.external_order_id && <> · Your order reference <span className="mono">{s.external_order_id}</span></>}
            </div>
          )}
        </section>
      ))}
    </>
  )
}
