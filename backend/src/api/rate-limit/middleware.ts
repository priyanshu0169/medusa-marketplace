import type { MedusaNextFunction, MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { getRateLimitStore, RateLimitStore } from "./stores"
import {
  counterKey,
  MINUTE_MS,
  normalizeIdentifier,
  RateLimitConfig,
  readRateLimitConfig,
  retryAfterSeconds,
} from "./windows"

type Rule = { kind: string; parts: string[]; limit: number; windowMs: number }
type Middleware = (req: MedusaRequest, res: MedusaResponse, next: MedusaNextFunction) => Promise<void>

function tooManyRequests(res: MedusaResponse, seconds: number) {
  res.setHeader("Retry-After", String(seconds))
  res.status(429).json({
    type: "not_allowed",
    code: "rate_limited",
    message: `Too many requests. Try again in ${seconds} seconds.`,
  })
}

let lastStoreErrorAt = 0
/** Store failures let the request through (availability first) and are logged at most once a minute. */
function logStoreError(req: MedusaRequest, error: unknown) {
  const now = Date.now()
  if (now - lastStoreErrorAt < MINUTE_MS) return
  lastStoreErrorAt = now
  const message = `Rate limiter store unavailable, requests are allowed: ${(error as Error)?.message ?? error}`
  try {
    req.scope.resolve("logger").error(message)
  } catch {
    console.error(message)
  }
}

const clientIp = (req: MedusaRequest) => req.ip || req.socket?.remoteAddress || "unknown"

/** Counts one hit against every rule; returns the Retry-After seconds of the first rule over its limit. */
async function firstExceeded(store: RateLimitStore, rules: Rule[]): Promise<number | null> {
  for (const rule of rules) {
    const hit = await store.incr(counterKey(rule.kind, ...rule.parts), rule.windowMs)
    const retry = retryAfterSeconds(hit, rule.limit)
    if (retry) return retry
  }
  return null
}

/** Generic limiter: `rules` builds the windows for this request from the current config. */
export function limitRequests(
  rules: (req: MedusaRequest, config: RateLimitConfig) => Rule[],
  getStore: () => RateLimitStore = getRateLimitStore
): Middleware {
  return async (req, res, next) => {
    const config = readRateLimitConfig()
    if (!config.enabled) return next()
    let retry: number | null
    try {
      retry = await firstExceeded(getStore(), rules(req, config))
    } catch (e) {
      logStoreError(req, e)
      return next()
    }
    if (retry) return tooManyRequests(res, retry)
    next()
  }
}

/**
 * Sign-in for one actor type (`/auth/<actor>/emailpass`): a window per IP, a window per IP + email, and a
 * lockout per email after repeated failed attempts (401) from any IP. A locked email is refused even with
 * the right password until the lockout ends.
 *
 * Each attempt is counted as a failure *before* the handler runs and refunded afterwards unless it failed
 * with 401. Counting after the response instead would let a fast client slip extra attempts in before a
 * slower store (Redis) has recorded the previous failure.
 */
export function limitSignIn(actor: string, getStore: () => RateLimitStore = getRateLimitStore): Middleware {
  return async (req, res, next) => {
    const config = readRateLimitConfig()
    if (!config.enabled) return next()
    const store = getStore()
    const identifier = normalizeIdentifier((req.body as Record<string, unknown> | undefined)?.email)
    const ip = clientIp(req)
    const lockoutMs = config.lockoutMinutes * MINUTE_MS
    const lockKey = identifier ? counterKey("lock", actor, identifier) : null
    const failKey = identifier ? counterKey("fail", actor, identifier) : null

    try {
      const lock = lockKey ? await store.peek(lockKey) : null
      if (lock) return tooManyRequests(res, Math.max(1, Math.ceil(lock.ttlMs / 1000)))
      const rules: Rule[] = [{ kind: "signin-ip", parts: [actor, ip], limit: config.signinPerIp, windowMs: MINUTE_MS }]
      if (identifier) {
        rules.push({ kind: "signin-id", parts: [actor, ip, identifier], limit: config.signinPerIdentifier, windowMs: MINUTE_MS })
      }
      const retry = await firstExceeded(store, rules)
      if (retry) return tooManyRequests(res, retry)

      if (failKey && lockKey) {
        const failures = await store.incr(failKey, lockoutMs)
        if (failures.count > config.lockoutFailures) {
          await store.incr(lockKey, lockoutMs)
          return tooManyRequests(res, Math.ceil(lockoutMs / 1000))
        }
        // Only a rejected password keeps the attempt counted.
        res.on("finish", () => {
          if (res.statusCode !== 401) store.decr(failKey).catch((e) => logStoreError(req, e))
        })
      }
    } catch (e) {
      logStoreError(req, e)
      return next()
    }

    next()
  }
}

/** Account creation (auth register, customer and vendor creation): per IP, one window per route. */
export const limitRegistration = (route: string) =>
  limitRequests((req, config) => [
    { kind: `register:${route}`, parts: [clientIp(req)], limit: config.registerPerIp, windowMs: MINUTE_MS },
  ])

/** Password reset request and update: per IP + identifier. */
export const limitPasswordReset = (actor: string) =>
  limitRequests((req, config) => {
    const body = (req.body ?? {}) as Record<string, unknown>
    const identifier = normalizeIdentifier(body.identifier ?? body.email) ?? ""
    return [
      { kind: "reset", parts: [actor, clientIp(req), identifier], limit: config.resetPerIdentifier, windowMs: MINUTE_MS },
    ]
  })

/** Checkout: per authenticated customer (runs after the customer auth middleware). */
export const limitCheckout = limitRequests((req, config) => {
  const actor = (req as MedusaRequest & { auth_context?: { actor_id?: string } }).auth_context?.actor_id
  return [{ kind: "checkout", parts: [actor ?? clientIp(req)], limit: config.checkoutPerCustomer, windowMs: MINUTE_MS }]
})
