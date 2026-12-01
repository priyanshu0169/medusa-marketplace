import { Heart, Info, MessageSquareText, ShoppingCart } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { buyerLogin } from "@/app/actions"
import { SubmitButton } from "@/components/submit-button"
import { buttonVariants } from "@/components/ui/button"
import { Card, Field, inputClass } from "@/components/ui/primitives"
import { cn } from "@/lib/cn"
import { DEMO_BUYERS } from "@/lib/demo-buyers"
import { demoMode } from "@/lib/demo-mode"
import { getContext, safeReturnTo } from "@/lib/medusa"

export const metadata: Metadata = { title: "Sign in" }

const REASONS: Record<string, { icon: typeof Info; text: string }> = {
  cart: { icon: ShoppingCart, text: "Sign in or create an account to add items to your cart." },
  wishlist: { icon: Heart, text: "Sign in or create an account to save products to your wishlist." },
  review: { icon: MessageSquareText, text: "Sign in to rate and review products." },
}

export default async function BuyerLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; returnTo?: string; reason?: string }>
}) {
  const { error, returnTo: rawReturnTo, reason } = await searchParams
  const returnTo = safeReturnTo(rawReturnTo)
  if ((await getContext()).token) redirect(returnTo)
  const registerHref = `/register?returnTo=${encodeURIComponent(returnTo)}`
  const why = reason ? REASONS[reason] : undefined

  return (
    <div className="mx-auto max-w-md space-y-4 py-4 sm:py-8">
      <Card className="p-6 sm:p-8">
        <h1 className="text-2xl font-bold">Welcome back</h1>
        <p className="mt-1 text-sm text-slate-600">Sign in to shop, check out and track your orders.</p>
        {why && (
          <p className="mt-4 flex items-start gap-2 rounded-xl bg-brand-50 px-3 py-2.5 text-sm text-brand-900">
            <why.icon className="mt-0.5 size-4 shrink-0" aria-hidden /> {why.text}
          </p>
        )}
        {error && <p className="mt-4 rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-800" role="alert">{error}</p>}
        <form action={buyerLogin} className="mt-5 space-y-4">
          <input type="hidden" name="returnTo" value={returnTo} />
          <Field label="Email"><input className={inputClass} name="email" type="email" required autoComplete="username" /></Field>
          <Field label="Password"><input className={inputClass} name="password" type="password" required autoComplete="current-password" /></Field>
          <SubmitButton className={cn(buttonVariants({ size: "lg" }), "w-full")} pendingText="Signing in…">Sign in</SubmitButton>
        </form>
        <p className="mt-5 text-center text-sm text-slate-600">
          New to NexaMart? <Link href={registerHref} className="font-medium text-brand hover:underline">Create an account</Link>
        </p>
      </Card>
      {demoMode() && (
        <Card className="bg-slate-50 p-5 text-xs text-slate-600" data-testid="demo-logins">
          <h2 className="text-sm font-semibold text-slate-900">Demo shopper logins</h2>
          <p className="mt-1">Synthetic accounts created by the seed (local demo only).</p>
          <ul className="mt-2 space-y-1">
            {DEMO_BUYERS.map((b) => (
              <li key={b.email}>
                <strong>{b.label}</strong>: <code>{b.email}</code> / <code>{b.password}</code>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}
