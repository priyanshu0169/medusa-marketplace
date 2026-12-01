import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { buyerRegister } from "@/app/actions"
import { SubmitButton } from "@/components/submit-button"
import { buttonVariants } from "@/components/ui/button"
import { Card, Field, inputClass } from "@/components/ui/primitives"
import { cn } from "@/lib/cn"
import { getContext, safeReturnTo } from "@/lib/medusa"

export const metadata: Metadata = { title: "Create account" }

export default async function BuyerRegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; returnTo?: string }>
}) {
  const { error, returnTo: rawReturnTo } = await searchParams
  const returnTo = safeReturnTo(rawReturnTo)
  if ((await getContext()).token) redirect(returnTo)

  return (
    <div className="mx-auto max-w-lg py-4 sm:py-8">
      <Card className="p-6 sm:p-8">
        <h1 className="text-2xl font-bold">Create your account</h1>
        <p className="mt-1 text-sm text-slate-600">One account for the whole marketplace: shop from every seller and track all your orders.</p>
        {error && <p className="mt-4 rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-800" role="alert">{error}</p>}
        <form action={buyerRegister} className="mt-5 grid gap-4 sm:grid-cols-2">
          <input type="hidden" name="returnTo" value={returnTo} />
          <Field label="First name"><input className={inputClass} name="first_name" required maxLength={80} autoComplete="given-name" /></Field>
          <Field label="Last name"><input className={inputClass} name="last_name" required maxLength={80} autoComplete="family-name" /></Field>
          <Field label="Email (your login)" className="sm:col-span-2"><input className={inputClass} name="email" type="email" required autoComplete="username" /></Field>
          <Field label="Password" hint="At least 8 characters" className="sm:col-span-2"><input className={inputClass} name="password" type="password" required minLength={8} autoComplete="new-password" /></Field>
          <Field label="Mobile (optional)" hint="Indian mobile, e.g. +91 98765 43210"><input className={inputClass} name="phone" type="tel" inputMode="tel" maxLength={20} autoComplete="tel" /></Field>
          <Field label="Company (optional)" hint="For business buyers"><input className={inputClass} name="company_name" maxLength={120} autoComplete="organization" /></Field>
          <SubmitButton className={cn(buttonVariants({ size: "lg" }), "w-full sm:col-span-2")} pendingText="Creating your account…">Create account</SubmitButton>
        </form>
        <p className="mt-5 text-center text-sm text-slate-600">
          Already have an account? <Link href={`/login?returnTo=${encodeURIComponent(returnTo)}`} className="font-medium text-brand hover:underline">Sign in</Link>
          <span className="mt-1 block text-xs text-slate-400">Demo only: use a made-up <code>.example</code> email.</span>
        </p>
      </Card>
    </div>
  )
}
