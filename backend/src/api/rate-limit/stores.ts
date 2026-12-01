import Redis from "ioredis"
import type { Hit } from "./windows"

/** Counter storage for fixed windows. `incr` starts the window on the first hit. */
export interface RateLimitStore {
  incr(key: string, windowMs: number): Promise<Hit>
  /** The current counter, or null when the key has expired or never existed. */
  peek(key: string): Promise<Hit | null>
  /** Lowers a live counter by one (never below zero); a missing or expired key stays missing. */
  decr(key: string): Promise<void>
}

/** Per-process counters, used when no Redis is configured (local development, tests). */
export class MemoryStore implements RateLimitStore {
  private entries = new Map<string, { count: number; expiresAt: number }>()
  private hits = 0

  constructor(private now: () => number = Date.now) {}

  async incr(key: string, windowMs: number): Promise<Hit> {
    const now = this.now()
    if (++this.hits % 1000 === 0) this.sweep(now)
    const current = this.entries.get(key)
    if (!current || current.expiresAt <= now) {
      this.entries.set(key, { count: 1, expiresAt: now + windowMs })
      return { count: 1, ttlMs: windowMs }
    }
    current.count += 1
    return { count: current.count, ttlMs: current.expiresAt - now }
  }

  async peek(key: string): Promise<Hit | null> {
    const now = this.now()
    const current = this.entries.get(key)
    if (!current || current.expiresAt <= now) return null
    return { count: current.count, ttlMs: current.expiresAt - now }
  }

  async decr(key: string): Promise<void> {
    const current = this.entries.get(key)
    if (current && current.expiresAt > this.now()) current.count = Math.max(0, current.count - 1)
  }

  private sweep(now: number) {
    for (const [key, entry] of this.entries) {
      if (entry.expiresAt <= now) this.entries.delete(key)
    }
  }
}

/** Shared counters across backend instances (`REDIS_URL`). */
export class RedisStore implements RateLimitStore {
  constructor(private redis: Pick<Redis, "multi" | "pexpire" | "eval">) {}

  async incr(key: string, windowMs: number): Promise<Hit> {
    const result = await this.redis.multi().incr(key).pttl(key).exec()
    const count = Number(result?.[0]?.[1] ?? 0)
    let ttlMs = Number(result?.[1]?.[1] ?? -1)
    if (ttlMs < 0) {
      // First hit (or a key that lost its expiry): start the window now.
      await this.redis.pexpire(key, windowMs)
      ttlMs = windowMs
    }
    return { count, ttlMs }
  }

  async peek(key: string): Promise<Hit | null> {
    const result = await this.redis.multi().get(key).pttl(key).exec()
    const value = result?.[0]?.[1]
    const ttlMs = Number(result?.[1]?.[1] ?? -2)
    if (value === null || value === undefined || ttlMs < 0) return null
    return { count: Number(value), ttlMs }
  }

  async decr(key: string): Promise<void> {
    // Only an existing key: a plain DECR on a missing key would create one without an expiry.
    await this.redis.eval(DECR_IF_EXISTS, 1, key)
  }
}

const DECR_IF_EXISTS = `if redis.call("exists", KEYS[1]) == 1 and tonumber(redis.call("get", KEYS[1])) > 0 then return redis.call("decr", KEYS[1]) end return 0`

let shared: { url: string | undefined; store: RateLimitStore } | null = null

/** One store per process: Redis when `REDIS_URL` is set, memory otherwise. */
export function getRateLimitStore(env: NodeJS.ProcessEnv = process.env): RateLimitStore {
  const url = env.REDIS_URL?.trim() || undefined
  if (!shared || shared.url !== url) {
    const store = url
      ? new RedisStore(new Redis(url, { maxRetriesPerRequest: 1, enableOfflineQueue: false, lazyConnect: false }))
      : new MemoryStore()
    shared = { url, store }
  }
  return shared.store
}
