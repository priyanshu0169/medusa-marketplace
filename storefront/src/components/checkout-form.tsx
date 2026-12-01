"use client"

import { ReactNode, useEffect, useState } from "react"
import { useFormStatus } from "react-dom"
import { payByCod, payByInvoice, saveShippingAddress } from "@/app/actions"
import { cn } from "@/lib/cn"
import { SubmitButton } from "./submit-button"
import { buttonVariants } from "./ui/button"

export const CHECKOUT_STEPS = ["Confirming your payment", "Creating your order", "Sending items to sellers", "Almost done"]

/** Full-screen progress while an order is being placed; it also blocks the page so nothing is clicked twice. */
export function ProgressOverlay({ active, title = "Placing your order…", steps = CHECKOUT_STEPS }: { active: boolean; title?: string; steps?: string[] }) {
  const [step, setStep] = useState(0)
  useEffect(() => {
    if (!active) return setStep(0)
    const t = setInterval(() => setStep((s) => Math.min(s + 1, steps.length - 1)), 1300)
    return () => clearInterval(t)
  }, [active, steps.length])
  if (!active) return null
  return (
    <div className="overlay" role="alertdialog" aria-modal="true" aria-label={title}>
      <div className="overlay-card">
        <span className="spinner big dark" aria-hidden />
        <h2>{title}</h2>
        <ol className="progress-steps">
          {steps.map((s, i) => (
            <li key={s} className={i < step ? "done" : i === step ? "now" : ""}>{s}</li>
          ))}
        </ol>
        <p className="hint">Please don&apos;t close this page.</p>
      </div>
    </div>
  )
}

function FormProgress() {
  const { pending } = useFormStatus()
  return <ProgressOverlay active={pending} />
}

/** Step 1: shipping address. */
export function AddressForm({ children }: { children: ReactNode }) {
  return (
    <form action={saveShippingAddress} className="space-y-4">
      {children}
      <SubmitButton className={cn(buttonVariants({ size: "lg" }), "w-full")} pendingText="Saving…">Continue to payment</SubmitButton>
    </form>
  )
}

/** "Pay by invoice" or "Cash on delivery": a normal form post with the same progress overlay. */
export function InvoiceForm({ disabled, method = "invoice" }: { disabled?: boolean; method?: "invoice" | "cod" }) {
  return (
    <form action={method === "cod" ? payByCod : payByInvoice}>
      <SubmitButton className={cn(buttonVariants({ size: "lg" }), "w-full")} disabled={disabled} pendingText="Placing order…">
        Place order
      </SubmitButton>
      <FormProgress />
    </form>
  )
}
