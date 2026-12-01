"use client"

import { X } from "lucide-react"
import { ReactNode, useEffect, useRef } from "react"
import { cn } from "@/lib/cn"

/**
 * Side sheet on the native <dialog> element: focus trapping, Escape to close and a backdrop come from the browser.
 * Used for the mobile menu and the mobile filters.
 */
export function Sheet({
  open,
  onClose,
  title,
  side = "left",
  children,
  footer,
}: {
  open: boolean
  onClose: () => void
  title: string
  side?: "left" | "right"
  children: ReactNode
  footer?: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-label={title}
      className={cn(
        "fixed inset-y-0 m-0 h-dvh max-h-dvh w-[88vw] max-w-sm bg-white p-0 shadow-2xl backdrop:bg-slate-900/40",
        side === "left" ? "left-0 right-auto" : "left-auto right-0"
      )}
    >
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <h2 className="text-base font-semibold">{title}</h2>
          <button onClick={onClose} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="Close">
            <X className="size-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-4 py-4">{children}</div>
        {footer && <div className="border-t border-slate-200 px-4 py-3">{footer}</div>}
      </div>
    </dialog>
  )
}
