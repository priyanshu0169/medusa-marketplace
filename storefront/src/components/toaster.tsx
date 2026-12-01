"use client"

import { CheckCircle2, CircleAlert, Info, X } from "lucide-react"
import Link from "next/link"
import { useSyncExternalStore } from "react"
import { cn } from "@/lib/cn"
import { dismissToast, toastStore } from "@/lib/ui-store"

const ICON = { success: CheckCircle2, error: CircleAlert, info: Info }
const TONE = { success: "text-emerald-600", error: "text-red-600", info: "text-brand" }
// The server snapshot must be the same object on every call, or React warns about an infinite loop.
const NO_TOASTS: ReturnType<typeof toastStore.get> = []

/** Notification stack (bottom right; bottom centre on phones). Screen readers hear new toasts through the live region. */
export function Toaster() {
  const toasts = useSyncExternalStore(toastStore.subscribe, toastStore.get, () => NO_TOASTS)
  return (
    <div className="pointer-events-none fixed inset-x-3 bottom-3 z-[60] flex flex-col items-center gap-2 sm:inset-x-auto sm:right-5 sm:bottom-5 sm:items-end" aria-live="polite" aria-atomic="false">
      {toasts.map((t) => {
        const Icon = ICON[t.kind]
        return (
          <div
            key={t.id}
            className="pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl border border-slate-200 bg-white p-3.5 text-sm shadow-lift animate-fade-in"
            role={t.kind === "error" ? "alert" : "status"}
            data-testid="toast"
          >
            <Icon className={cn("mt-0.5 size-5 shrink-0", TONE[t.kind])} aria-hidden />
            <div className="min-w-0 flex-1">
              <strong className="block font-semibold text-slate-900">{t.title}</strong>
              {t.body && <span className="block text-slate-600">{t.body}</span>}
              {t.action && (
                <Link href={t.action.href} className="mt-1 inline-block font-medium text-brand hover:underline" onClick={() => dismissToast(t.id)}>
                  {t.action.label}
                </Link>
              )}
            </div>
            <button className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600" aria-label="Dismiss" onClick={() => dismissToast(t.id)}>
              <X className="size-4" />
            </button>
          </div>
        )
      })}
    </div>
  )
}
