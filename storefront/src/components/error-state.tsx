"use client"

import { ReactNode, useEffect } from "react"
import { AlertIcon } from "./icons"

/**
 * Body of the error.tsx boundaries. Shows fixed copy only: in production Server Component
 * errors arrive with a generic message, and the digest is the only detail safe to show.
 */
export function ErrorState({
  error,
  retry,
  title,
  children,
}: {
  error: unknown
  retry: () => void
  title: string
  children?: ReactNode
}) {
  useEffect(() => {
    console.error(error)
  }, [error])

  const digest = error instanceof Error && "digest" in error ? String(error.digest) : null

  return (
    <div className="empty-state error-state" role="alert" data-testid="error-state">
      <span className="empty-icon"><AlertIcon /></span>
      <h1>{title}</h1>
      <p>Something went wrong on our side. Please try again in a moment.</p>
      <div className="empty-actions">
        <button type="button" className="btn" onClick={() => retry()}>Try again</button>
        {children}
      </div>
      {digest && <p className="error-ref">Reference: <code>{digest}</code></p>}
    </div>
  )
}
