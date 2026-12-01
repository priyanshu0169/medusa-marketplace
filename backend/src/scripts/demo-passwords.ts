import crypto from "crypto"

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"])

/**
 * True when the seed writes to a database on this machine. The documented demo passwords (README) may only
 * ever exist there: anyone who reads the README could otherwise sign in to a hosted copy.
 * Reads DATABASE_URL, or DB_HOST as set for the integration test runner.
 */
export function isLocalDatabase(env: NodeJS.ProcessEnv = process.env): boolean {
  let host: string | undefined
  if (env.DATABASE_URL) {
    try {
      host = new URL(env.DATABASE_URL).hostname
    } catch {
      return false
    }
  } else {
    host = env.DB_HOST
  }
  return Boolean(host && LOCAL_HOSTS.has(host.toLowerCase()))
}

/**
 * Passwords for seeded demo logins: the documented ones on a local database, otherwise a random password
 * per login (24 characters) that the seed prints once and never stores in clear text.
 */
export function demoPasswordPolicy(env: NodeJS.ProcessEnv = process.env) {
  const local = isLocalDatabase(env)
  const generated: Array<{ email: string; password: string }> = []
  return {
    local,
    generated,
    passwordFor(email: string, documented: string): string {
      if (local) return documented
      const password = crypto.randomBytes(18).toString("base64url")
      generated.push({ email, password })
      return password
    },
  }
}
