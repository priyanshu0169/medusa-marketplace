/**
 * Demo logins are listed on the sign-in pages only on machines that opt in with `DEMO_MODE=true`.
 * It's a server-side variable (no NEXT_PUBLIC_ prefix): read at request time in Server Components and
 * never inlined into the browser bundle.
 */
export function demoMode(env: Record<string, string | undefined> = process.env): boolean {
  return env.DEMO_MODE?.trim().toLowerCase() === "true"
}
