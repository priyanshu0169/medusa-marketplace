import crypto from "crypto"

/**
 * Fixed-window rate limiting, framework-free so it can be unit-tested without a server.
 * A counter key lives for one window; the first hit starts the window.
 */

export type RateLimitConfig = {
  enabled: boolean
  signinPerIdentifier: number
  signinPerIp: number
  registerPerIp: number
  resetPerIdentifier: number
  checkoutPerCustomer: number
  lockoutFailures: number
  lockoutMinutes: number
}

export const DEFAULT_RATE_LIMITS: RateLimitConfig = {
  enabled: true,
  signinPerIdentifier: 10,
  signinPerIp: 30,
  registerPerIp: 10,
  resetPerIdentifier: 5,
  checkoutPerCustomer: 10,
  lockoutFailures: 10,
  lockoutMinutes: 15,
}

export const MINUTE_MS = 60_000

const positiveInt = (value: string | undefined, fallback: number) => {
  const n = Number(value)
  return Number.isInteger(n) && n > 0 ? n : fallback
}

/** Read per request, so limits can be changed through the environment without a code change. */
export function readRateLimitConfig(env: NodeJS.ProcessEnv = process.env): RateLimitConfig {
  const d = DEFAULT_RATE_LIMITS
  return {
    enabled: env.RATE_LIMIT_ENABLED?.trim().toLowerCase() !== "false",
    signinPerIdentifier: positiveInt(env.RATE_LIMIT_SIGNIN_PER_IDENTIFIER, d.signinPerIdentifier),
    signinPerIp: positiveInt(env.RATE_LIMIT_SIGNIN_PER_IP, d.signinPerIp),
    registerPerIp: positiveInt(env.RATE_LIMIT_REGISTER_PER_IP, d.registerPerIp),
    resetPerIdentifier: positiveInt(env.RATE_LIMIT_RESET_PER_IDENTIFIER, d.resetPerIdentifier),
    checkoutPerCustomer: positiveInt(env.RATE_LIMIT_CHECKOUT_PER_CUSTOMER, d.checkoutPerCustomer),
    lockoutFailures: positiveInt(env.RATE_LIMIT_LOCKOUT_FAILURES, d.lockoutFailures),
    lockoutMinutes: positiveInt(env.RATE_LIMIT_LOCKOUT_MINUTES, d.lockoutMinutes),
  }
}

/** Store keys never contain raw emails or IP addresses. */
export function counterKey(kind: string, ...parts: string[]): string {
  const digest = crypto.createHash("sha256").update(parts.join("\u0000")).digest("hex").slice(0, 32)
  return `rl:${kind}:${digest}`
}

/** Sign-in identifiers are compared case-insensitively, as Medusa's emailpass provider does. */
export function normalizeIdentifier(value: unknown): string | null {
  if (typeof value !== "string") return null
  const v = value.trim().toLowerCase()
  return v ? v : null
}

export type Hit = { count: number; ttlMs: number }

/** Over the limit → the seconds until the window ends (at least 1), otherwise null. */
export function retryAfterSeconds(hit: Hit, limit: number): number | null {
  return hit.count > limit ? Math.max(1, Math.ceil(hit.ttlMs / 1000)) : null
}
