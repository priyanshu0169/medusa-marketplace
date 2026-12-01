"use client"

import { ErrorState } from "@/components/error-state"

/**
 * Bootstrap failure: the shop layout couldn't load the storefront config (usually the backend
 * is down). Branding comes from that config, so this page uses the neutral default styles.
 */
export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="error-page">
      <ErrorState error={error} retry={retry} title="We can't reach the store right now" />
    </main>
  )
}
