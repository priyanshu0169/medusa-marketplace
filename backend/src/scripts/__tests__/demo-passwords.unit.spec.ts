import { demoPasswordPolicy, isLocalDatabase } from "../demo-passwords"

describe("isLocalDatabase", () => {
  it("accepts only loopback hosts", () => {
    expect(isLocalDatabase({ DATABASE_URL: "postgres://medusa:medusa@localhost:5433/medusa_poc" })).toBe(true)
    expect(isLocalDatabase({ DATABASE_URL: "postgres://nexamart:x@127.0.0.1:5434/nexamart" })).toBe(true)
    expect(isLocalDatabase({ DATABASE_URL: "postgres://u:p@[::1]:5432/db" })).toBe(true)
    expect(isLocalDatabase({ DATABASE_URL: "postgresql://u:p@ep-cool-name-123.ap-southeast-1.aws.neon.tech/medusa_poc?sslmode=require" })).toBe(false)
    expect(isLocalDatabase({ DATABASE_URL: "postgres://u:p@localhost.evil.example/db" })).toBe(false)
  })

  it("falls back to DB_HOST (the integration test runner) and treats unknown or invalid as not local", () => {
    expect(isLocalDatabase({ DB_HOST: "localhost" })).toBe(true)
    expect(isLocalDatabase({ DB_HOST: "db.internal" })).toBe(false)
    expect(isLocalDatabase({})).toBe(false)
    expect(isLocalDatabase({ DATABASE_URL: "not a url" })).toBe(false)
  })
})

describe("demoPasswordPolicy", () => {
  it("keeps the documented passwords on a local database", () => {
    const p = demoPasswordPolicy({ DATABASE_URL: "postgres://u:p@localhost:5433/db" })
    expect(p.passwordFor("a@x.example", "demo-buyer-1")).toBe("demo-buyer-1")
    expect(p.generated).toEqual([])
  })

  it("generates a distinct random password per login elsewhere and records it for the one-time printout", () => {
    const p = demoPasswordPolicy({ DATABASE_URL: "postgres://u:p@db.neon.tech/db" })
    const a = p.passwordFor("a@x.example", "demo-buyer-1")
    const b = p.passwordFor("b@x.example", "demo-buyer-2")
    expect(a).not.toBe("demo-buyer-1")
    expect(a.length).toBeGreaterThanOrEqual(20)
    expect(a).not.toBe(b)
    expect(p.generated.map((g) => g.email)).toEqual(["a@x.example", "b@x.example"])
  })
})
