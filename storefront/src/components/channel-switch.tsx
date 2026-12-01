"use client"

import { useFormStatus } from "react-dom"
import { selectChannel } from "@/app/actions"
import { cn } from "@/lib/cn"

const LABEL: Record<string, string> = { business: "Business (B2B)", consumer: "Consumer (B2C)" }

function Options({ codes, current }: { codes: string[]; current: string }) {
  const { pending, data } = useFormStatus()
  const target = pending ? String(data?.get("channel")) : current
  return (
    <>
      {codes.map((code) => (
        <button
          key={code}
          name="channel"
          value={code}
          aria-pressed={code === target}
          className={cn(
            "rounded-full px-3 py-1 text-xs font-medium transition-colors disabled:cursor-wait",
            code === target ? "bg-white text-brand-800 shadow-sm" : "text-current opacity-80 hover:opacity-100"
          )}
          disabled={pending}
        >
          {LABEL[code] ?? code}
        </button>
      ))}
    </>
  )
}

/** Segmented control for the sales channel; the catalog reloads with that channel's products. */
export function ChannelSwitch({ codes, current, className }: { codes: string[]; current: string; className?: string }) {
  return (
    <form action={selectChannel} className={cn("inline-flex gap-1 rounded-full bg-black/15 p-1", className)} aria-label="Shopping as">
      <Options codes={codes} current={current} />
    </form>
  )
}
