import { BadgeCheck, Building2, Clock, XCircle } from "lucide-react"
import type { Metadata } from "next"
import { applyForBusinessVerification } from "@/app/actions"
import { SubmitButton } from "@/components/submit-button"
import { buttonVariants, ButtonLink } from "@/components/ui/button"
import { Card, EmptyState, Field, inputClass } from "@/components/ui/primitives"
import { cn } from "@/lib/cn"
import { INDIAN_STATES, stateForGstCode } from "@/lib/india"
import { getBusinessVerification, getContext } from "@/lib/medusa"

export const metadata: Metadata = { title: "Business account" }

const STATUS = {
  pending: { title: "Under review", body: "We're checking your GSTIN. You can keep shopping in the Consumer channel meanwhile.", icon: Clock, tone: "border-amber-200 bg-amber-50 text-amber-900" },
  approved: { title: "Verified business", body: "You can buy in the Business channel and pay by invoice.", icon: BadgeCheck, tone: "border-emerald-200 bg-emerald-50 text-emerald-900" },
  rejected: { title: "Not approved", body: "Check the details below and apply again.", icon: XCircle, tone: "border-red-200 bg-red-50 text-red-900" },
} as const

export default async function BusinessAccountPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams
  const { customer } = await getContext()

  if (!customer) {
    return (
      <EmptyState icon={<Building2 />} title="Business account" action={<ButtonLink href="/login?returnTo=/account/business">Sign in</ButtonLink>}>
        Sign in to apply for a verified business account.
      </EmptyState>
    )
  }

  const { application, verified } = await getBusinessVerification()
  const status = verified ? "approved" : application?.status
  const canApply = !verified && application?.status !== "pending"
  const s = status ? STATUS[status] : null

  return (
    <div className="max-w-2xl space-y-5" data-testid="business-account">
      <div>
        <h1 className="text-2xl font-bold sm:text-3xl">Business account</h1>
        <p className="mt-1 text-sm text-slate-600">
          Verified businesses buy in the Business channel and can pay by invoice. We verify your GSTIN before you can check out there.
        </p>
      </div>
      {error && <div className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">{error}</div>}

      {s ? (
        <div className={cn("flex gap-3 rounded-2xl border p-4", s.tone)} data-testid="business-status">
          <s.icon className="mt-0.5 size-5 shrink-0" aria-hidden />
          <div className="text-sm">
            <strong className="block text-base">{s.title}</strong>
            <p>{s.body}</p>
            {application && (
              <p className="mt-1 opacity-80">
                {application.legal_name} · GSTIN {application.gstin} · {stateForGstCode(application.state_code)}
                {application.status === "rejected" && application.note ? ` · Reason: ${application.note}` : ""}
              </p>
            )}
          </div>
        </div>
      ) : (
        <p className="text-sm text-slate-500" data-testid="business-none">No application yet.</p>
      )}

      {canApply && (
        <Card className="p-5">
          <form action={applyForBusinessVerification} className="space-y-4">
            <h2 className="text-lg font-semibold">Apply for verification</h2>
            <Field label="Legal business name">
              <input className={inputClass} name="legal_name" required minLength={2} maxLength={200} autoComplete="organization" defaultValue={customer.company_name ?? ""} />
            </Field>
            <Field label="GSTIN (15 characters)">
              <input className={cn(inputClass, "font-mono uppercase")} name="gstin" required minLength={15} maxLength={20} pattern="[0-9A-Za-z ]{15,20}" autoCapitalize="characters" spellCheck={false} placeholder="27AAPFU0939F1ZV" />
            </Field>
            <Field label="State of registration">
              <select className={inputClass} name="state" required defaultValue="">
                <option value="" disabled>Choose a state</option>
                {INDIAN_STATES.map((st) => <option key={st.code} value={st.code}>{st.name}</option>)}
              </select>
            </Field>
            <SubmitButton className={buttonVariants({ size: "lg" })} pendingText="Submitting…">Apply for verification</SubmitButton>
            <p className="text-xs text-slate-500">Demo only: the GSTIN is checked for format and checksum, not against the GST portal.</p>
          </form>
        </Card>
      )}
    </div>
  )
}
