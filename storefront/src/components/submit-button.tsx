"use client"

import { ComponentProps, ReactNode } from "react"
import { useFormStatus } from "react-dom"

/** Form submit button that shows a spinner and blocks double submits while the server action runs. */
export function SubmitButton({
  children,
  pendingText,
  disabled,
  className = "btn",
  ...rest
}: ComponentProps<"button"> & { pendingText?: ReactNode }) {
  const { pending } = useFormStatus()
  return (
    <button {...rest} type="submit" className={className} disabled={disabled || pending} aria-busy={pending}>
      {pending ? (
        <>
          <span className="spinner" aria-hidden />
          {pendingText ?? children}
        </>
      ) : (
        children
      )}
    </button>
  )
}
