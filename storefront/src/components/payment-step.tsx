"use client"

import { PayPalButtons, PayPalScriptProvider } from "@paypal/react-paypal-js"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { payWithPayPal } from "@/app/actions"
import { toast } from "@/lib/ui-store"
import { InvoiceForm, ProgressOverlay } from "./checkout-form"

type Method = "paypal" | "invoice" | "cod"

/**
 * Checkout step 2. PayPal uses the standard @paypal/react-paypal-js flow: PayPal's own buttons,
 * the buyer approves in PayPal's (sandbox) popup, the order is captured client-side, and the
 * capture is handed to the backend, which checks it before Medusa creates the order.
 */
export function PaymentStep({
  amount,
  currency,
  cartId,
  paypalClientId,
  invoiceAllowed,
  codAllowed = false,
  verificationNeeded = false,
  disabled,
}: {
  amount: number
  currency: string
  cartId: string
  paypalClientId?: string
  invoiceAllowed: boolean
  /** The cart's region offers cash on delivery. */
  codAllowed?: boolean
  /** Business channel, customer not verified yet: the backend refuses checkout until verification. */
  verificationNeeded?: boolean
  disabled?: boolean
}) {
  const router = useRouter()
  const [method, setMethod] = useState<Method>(paypalClientId ? "paypal" : codAllowed ? "cod" : "invoice")
  const [finishing, setFinishing] = useState(false)
  const value = amount.toFixed(2)
  const code = currency.toUpperCase()

  if (verificationNeeded) {
    return (
      <p className="notice" data-testid="business-verification-needed">
        Verify your business to buy in the Business channel. <a href="/account/business">Apply with your GSTIN</a>, or
        switch to the Consumer channel to buy now.
      </p>
    )
  }

  // The backend refuses any other method, so offer nothing rather than a form that can only fail.
  if (!paypalClientId && !invoiceAllowed && !codAllowed) {
    return (
      <p className="notice" data-testid="no-payment-method">
        No payment method is available for this channel right now.
      </p>
    )
  }

  return (
    <div className="payment-step">
      <div className="method-list" role="radiogroup" aria-label="Payment method">
        {paypalClientId && (
          <label className={`method ${method === "paypal" ? "on" : ""}`}>
            <input type="radio" name="method" checked={method === "paypal"} onChange={() => setMethod("paypal")} />
            <span className="method-text">
              <strong>PayPal</strong>
              <span className="muted small">PayPal balance, Pay Later or card. Sandbox: test account, no real money.</span>
            </span>
            <span className="paypal-mark" aria-hidden>PayPal</span>
          </label>
        )}
        {codAllowed && (
          <label className={`method ${method === "cod" ? "on" : ""}`}>
            <input type="radio" name="method" checked={method === "cod"} onChange={() => setMethod("cod")} />
            <span className="method-text">
              <strong>Cash on delivery</strong>
              <span className="muted small">Pay the courier when your order arrives. Nothing is charged now.</span>
            </span>
          </label>
        )}
        {invoiceAllowed && (
          <label className={`method ${method === "invoice" ? "on" : ""}`}>
            <input type="radio" name="method" checked={method === "invoice"} onChange={() => setMethod("invoice")} />
            <span className="method-text">
              <strong>Pay by invoice</strong>
              <span className="muted small">Business accounts. Net 30 terms; nothing is charged now.</span>
            </span>
          </label>
        )}
      </div>

      {method === "paypal" && paypalClientId && (
        <div className="paypal-box" data-testid="paypal-buttons">
          {disabled ? (
            <p className="muted small">Remove unavailable items to pay.</p>
          ) : (
            <PayPalScriptProvider options={{ clientId: paypalClientId, currency: code, intent: "capture" }}>
              <PayPalButtons
                style={{ layout: "vertical", color: "gold", shape: "rect", label: "paypal" }}
                // Re-create the buttons if the total changes, so PayPal never charges a stale amount.
                forceReRender={[value, code]}
                createOrder={(_, actions) =>
                  actions.order.create({
                    intent: "CAPTURE",
                    purchase_units: [
                      { amount: { currency_code: code, value }, custom_id: cartId, description: "Marketplace order" },
                    ],
                    application_context: { shipping_preference: "NO_SHIPPING" },
                  })
                }
                onApprove={async (_, actions) => {
                  setFinishing(true)
                  try {
                    const details = await actions.order!.capture()
                    const capture = details.purchase_units?.[0]?.payments?.captures?.[0]
                    const result = await payWithPayPal({
                      paypal_order_id: details.id!,
                      paypal_status: details.status,
                      paypal_amount: capture?.amount?.value ?? value,
                      paypal_currency: capture?.amount?.currency_code ?? code,
                      paypal_capture_id: capture?.id,
                      payer_email: details.payer?.email_address,
                    })
                    if (!result.ok) {
                      setFinishing(false)
                      toast.error("We couldn't place your order", result.error)
                      return
                    }
                    router.push(`/orders/${result.orderId}?placed=1`)
                  } catch (e) {
                    setFinishing(false)
                    toast.error("PayPal payment failed", (e as Error)?.message ?? "Please try again.")
                  }
                }}
                onCancel={() => toast.info("Payment cancelled", "You haven't been charged. Choose a payment method to continue.")}
                onError={(e) => toast.error("PayPal is unavailable", String(e?.message ?? "Please try again or choose another payment method."))}
              />
            </PayPalScriptProvider>
          )}
        </div>
      )}

      {method === "invoice" && <InvoiceForm disabled={disabled} />}
      {method === "cod" && <InvoiceForm disabled={disabled} method="cod" />}

      <ProgressOverlay active={finishing} title="Completing your PayPal payment…" />
    </div>
  )
}
