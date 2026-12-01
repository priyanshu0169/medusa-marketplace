import { EventEmitter } from "events"
import { limitRequests, limitSignIn } from "../middleware"
import { MemoryStore, RateLimitStore, RedisStore } from "../stores"
import { counterKey, DEFAULT_RATE_LIMITS, normalizeIdentifier, readRateLimitConfig, retryAfterSeconds } from "../windows"

/** Minimal request/response doubles for Medusa (Express) middlewares. */
function fakeReq(body: Record<string, unknown> = {}, ip = "203.0.113.7") {
  return { body, ip, scope: { resolve: () => ({ error: jest.fn() }) } } as any
}
function fakeRes() {
  const res: any = new EventEmitter()
  res.statusCode = 200
  res.headers = {} as Record<string, string>
  res.setHeader = (k: string, v: string) => (res.headers[k] = v)
  res.status = (code: number) => ((res.statusCode = code), res)
  res.json = (body: unknown) => ((res.body = body), res)
  return res
}
/** Runs a middleware once; returns whether it called next() and the response double. */
async function run(mw: any, req = fakeReq(), status = 200) {
  const res = fakeRes()
  let passed = false
  await mw(req, res, () => {
    passed = true
  })
  if (passed) {
    res.statusCode = status
    res.emit("finish")
    await new Promise((r) => setImmediate(r)) // let the post-response bookkeeping settle
  }
  return { passed, res }
}

describe("rate-limit config and keys", () => {
  it("uses the documented defaults and accepts positive integer overrides only", () => {
    expect(readRateLimitConfig({})).toEqual(DEFAULT_RATE_LIMITS)
    const c = readRateLimitConfig({ RATE_LIMIT_SIGNIN_PER_IDENTIFIER: "3", RATE_LIMIT_CHECKOUT_PER_CUSTOMER: "-1", RATE_LIMIT_ENABLED: "FALSE" })
    expect(c).toMatchObject({ signinPerIdentifier: 3, checkoutPerCustomer: DEFAULT_RATE_LIMITS.checkoutPerCustomer, enabled: false })
  })

  it("never puts raw emails or IPs into store keys", () => {
    const key = counterKey("signin-id", "customer", "203.0.113.7", "jane@example.com")
    expect(key).toMatch(/^rl:signin-id:[0-9a-f]{32}$/)
    expect(key).not.toContain("jane")
    expect(key).not.toContain("203.0.113.7")
  })

  it("normalises identifiers case-insensitively and rejects non-strings", () => {
    expect(normalizeIdentifier("  Jane@Example.COM ")).toBe("jane@example.com")
    expect(normalizeIdentifier("")).toBeNull()
    expect(normalizeIdentifier({ $ne: 1 })).toBeNull()
  })

  it("asks to retry only over the limit, for at least one second", () => {
    expect(retryAfterSeconds({ count: 10, ttlMs: 30_000 }, 10)).toBeNull()
    expect(retryAfterSeconds({ count: 11, ttlMs: 29_001 }, 10)).toBe(30)
    expect(retryAfterSeconds({ count: 11, ttlMs: 5 }, 10)).toBe(1)
  })
})

describe("MemoryStore", () => {
  it("counts within a window and starts over after it expires", async () => {
    let now = 1_000_000
    const store = new MemoryStore(() => now)
    expect(await store.incr("k", 60_000)).toEqual({ count: 1, ttlMs: 60_000 })
    now += 20_000
    expect(await store.incr("k", 60_000)).toEqual({ count: 2, ttlMs: 40_000 })
    expect(await store.peek("k")).toEqual({ count: 2, ttlMs: 40_000 })
    now += 40_000
    expect(await store.peek("k")).toBeNull()
    expect(await store.incr("k", 60_000)).toEqual({ count: 1, ttlMs: 60_000 })
  })

  it("refunds only live counters and never below zero", async () => {
    let now = 0
    const store = new MemoryStore(() => now)
    await store.decr("missing")
    expect(await store.peek("missing")).toBeNull()
    await store.incr("k", 1000)
    await store.decr("k")
    await store.decr("k")
    expect(await store.peek("k")).toEqual({ count: 0, ttlMs: 1000 })
  })
})

describe("RedisStore", () => {
  it("increments atomically and sets the expiry on the first hit only", async () => {
    const pexpire = jest.fn().mockResolvedValue(1)
    const replies = [
      [[null, 1], [null, -1]], // first hit: no expiry yet
      [[null, 2], [null, 41_000]],
    ]
    const multi = () => {
      const chain: any = { incr: () => chain, pttl: () => chain, get: () => chain, exec: async () => replies.shift() }
      return chain
    }
    const evalMock = jest.fn().mockResolvedValue(0)
    const store = new RedisStore({ multi, pexpire, eval: evalMock } as any)
    expect(await store.incr("k", 60_000)).toEqual({ count: 1, ttlMs: 60_000 })
    expect(await store.incr("k", 60_000)).toEqual({ count: 2, ttlMs: 41_000 })
    expect(pexpire).toHaveBeenCalledTimes(1)
    await store.decr("k")
    // Refunds go through a script that only touches an existing key (a bare DECR would create one without expiry).
    expect(evalMock).toHaveBeenCalledWith(expect.stringContaining("exists"), 1, "k")
  })
})

describe("middlewares", () => {
  const saved = { ...process.env }
  afterEach(() => {
    process.env = { ...saved }
  })

  it("answers 429 with Retry-After and code rate_limited once the limit is passed", async () => {
    const store = new MemoryStore()
    const mw = limitRequests(() => [{ kind: "t", parts: ["x"], limit: 2, windowMs: 60_000 }], () => store)
    expect((await run(mw)).passed).toBe(true)
    expect((await run(mw)).passed).toBe(true)
    const { passed, res } = await run(mw)
    expect(passed).toBe(false)
    expect(res.statusCode).toBe(429)
    expect(res.body).toMatchObject({ code: "rate_limited" })
    expect(Number(res.headers["Retry-After"])).toBeGreaterThanOrEqual(1)
  })

  it("lets requests through when the store fails (fail open)", async () => {
    const down = () => Promise.reject(new Error("down"))
    const broken: RateLimitStore = { incr: down, peek: down, decr: down }
    expect((await run(limitRequests(() => [{ kind: "t", parts: ["x"], limit: 0, windowMs: 1 }], () => broken))).passed).toBe(true)
    expect((await run(limitSignIn("customer", () => broken), fakeReq({ email: "a@b.c" }))).passed).toBe(true)
  })

  it("does nothing when RATE_LIMIT_ENABLED=false", async () => {
    process.env.RATE_LIMIT_ENABLED = "false"
    const store = new MemoryStore()
    const mw = limitRequests(() => [{ kind: "t", parts: ["x"], limit: 0, windowMs: 60_000 }], () => store)
    expect((await run(mw)).passed).toBe(true)
  })

  it("locks an email after repeated failed sign-ins from any IP, even with the right password", async () => {
    process.env.RATE_LIMIT_LOCKOUT_FAILURES = "3"
    const store = new MemoryStore()
    const mw = limitSignIn("vendor", () => store)
    for (const ip of ["198.51.100.1", "198.51.100.2", "198.51.100.3"]) {
      expect((await run(mw, fakeReq({ email: "owner@vendor.example" }, ip), 401)).passed).toBe(true)
    }
    const locked = await run(mw, fakeReq({ email: "OWNER@vendor.example" }, "198.51.100.9"), 200)
    expect(locked.passed).toBe(false)
    expect(locked.res.statusCode).toBe(429)
    // Another email is unaffected.
    expect((await run(mw, fakeReq({ email: "other@vendor.example" }, "198.51.100.9"))).passed).toBe(true)
  })

  it("enforces the lockout even when the store answers slowly (no race with the previous failure)", async () => {
    process.env.RATE_LIMIT_LOCKOUT_FAILURES = "3"
    const memory = new MemoryStore()
    const later = <T>(v: Promise<T>) => new Promise<T>((r) => setTimeout(() => r(v), 15))
    // Every operation resolves after 15 ms, like a network round trip; run() doesn't wait that long after a response.
    const slow: RateLimitStore = {
      incr: (k, w) => later(memory.incr(k, w)),
      peek: (k) => later(memory.peek(k)),
      decr: (k) => later(memory.decr(k)),
    }
    const mw = limitSignIn("vendor", () => slow)
    for (let i = 0; i < 3; i++) expect((await run(mw, fakeReq({ email: "fast@vendor.example" }), 401)).passed).toBe(true)
    const next = await run(mw, fakeReq({ email: "fast@vendor.example" }), 200)
    expect(next.passed).toBe(false)
    expect(next.res.statusCode).toBe(429)
  })

  it("lets the email sign in again once the lockout has expired", async () => {
    process.env.RATE_LIMIT_LOCKOUT_FAILURES = "2"
    process.env.RATE_LIMIT_LOCKOUT_MINUTES = "15"
    let now = 1_000_000
    const store = new MemoryStore(() => now)
    const mw = limitSignIn("customer", () => store)
    // Different IPs so only the lockout (not the per-IP windows) is in play.
    for (const ip of ["198.51.100.1", "198.51.100.2"]) expect((await run(mw, fakeReq({ email: "back@example.com" }, ip), 401)).passed).toBe(true)
    expect((await run(mw, fakeReq({ email: "back@example.com" }, "198.51.100.3"), 200)).res.statusCode).toBe(429)
    now += 15 * 60_000 + 1
    expect((await run(mw, fakeReq({ email: "back@example.com" }, "198.51.100.4"), 200)).passed).toBe(true)
  })

  it("doesn't count successful sign-ins as failures", async () => {
    process.env.RATE_LIMIT_LOCKOUT_FAILURES = "2"
    const store = new MemoryStore()
    const mw = limitSignIn("customer", () => store)
    for (let i = 0; i < 5; i++) expect((await run(mw, fakeReq({ email: "jane@example.com" }), 200)).passed).toBe(true)
  })

  it("limits sign-ins per IP and email, independently of other emails", async () => {
    process.env.RATE_LIMIT_SIGNIN_PER_IDENTIFIER = "2"
    const store = new MemoryStore()
    const mw = limitSignIn("customer", () => store)
    expect((await run(mw, fakeReq({ email: "jane@example.com" }), 401)).passed).toBe(true)
    expect((await run(mw, fakeReq({ email: "jane@example.com" }), 401)).passed).toBe(true)
    expect((await run(mw, fakeReq({ email: "jane@example.com" }))).res.statusCode).toBe(429)
    expect((await run(mw, fakeReq({ email: "sam@example.com" }))).passed).toBe(true)
  })
})
