import { loadEnv, defineConfig } from '@medusajs/framework/utils'

loadEnv(process.env.NODE_ENV || 'development', process.cwd())

// Hosted Postgres (Neon) only accepts TLS. Medusa hands its driver `ssl: false` and ignores
// `sslmode` in the URL, so turn TLS on when the connection string asks for it.
const databaseSsl = /[?&]sslmode=(require|verify-ca|verify-full)\b/.test(process.env.DATABASE_URL ?? "")

// With REDIS_URL (Docker Compose locally, a managed Redis in production) events, workflows, locks, cache and
// admin sessions live in Redis. Without it, Medusa's in-memory defaults stay exactly as before.
const redisUrl = process.env.REDIS_URL?.trim() || undefined
const redisModules = redisUrl
  ? [
      { resolve: "@medusajs/medusa/event-bus-redis", options: { redisUrl } },
      { resolve: "@medusajs/medusa/workflow-engine-redis", options: { redis: { redisUrl } } },
      {
        resolve: "@medusajs/medusa/locking",
        options: {
          providers: [{ resolve: "@medusajs/medusa/locking-redis", id: "locking-redis", is_default: true, options: { redisUrl } }],
        },
      },
      {
        resolve: "@medusajs/medusa/caching",
        options: {
          providers: [{ resolve: "@medusajs/medusa/caching-redis", id: "caching-redis", is_default: true, options: { redisUrl } }],
        },
      },
    ]
  : []

// Uploaded files (generated product images today, vendor uploads later) are served by this backend under /static.
// The local provider defaults its URLs to port 9000, so give it this server's public URL.
const fileBackendUrl = `${(process.env.MEDUSA_BACKEND_URL || `http://localhost:${process.env.PORT || 9000}`).replace(/\/$/, "")}/static`

const workerMode = (["shared", "server", "worker"] as const).find((m) => m === process.env.MEDUSA_WORKER_MODE) ?? "shared"

module.exports = defineConfig({
  projectConfig: {
    databaseUrl: process.env.DATABASE_URL,
    redisUrl,
    workerMode,
    databaseDriverOptions: databaseSsl ? { connection: { ssl: { rejectUnauthorized: true } } } : undefined,
    http: {
      storeCors: process.env.STORE_CORS!,
      adminCors: process.env.ADMIN_CORS!,
      authCors: process.env.AUTH_CORS!,
      // No fallback: Medusa uses "supersecret" in development and refuses to start in production
      // when these are missing.
      jwtSecret: process.env.JWT_SECRET,
      cookieSecret: process.env.COOKIE_SECRET,
    }
  },
  admin: {
    // Unset in production: the admin is served by this same server, so "/" (Medusa's default) works.
    backendUrl: process.env.MEDUSA_BACKEND_URL || "/",
    // A worker-mode deployment doesn't serve the dashboard.
    disable: process.env.DISABLE_MEDUSA_ADMIN === "true",
  },
  modules: [
    ...redisModules,
    { resolve: "./src/modules/marketplace" },
    { resolve: "./src/modules/catalog-ext" },
    { resolve: "./src/modules/engagement" },
    { resolve: "./src/modules/catalog-search" },
    { resolve: "./src/modules/mock-vendor" },
    {
      // Medusa's payment module plus PayPal (sandbox only) and cash on delivery. The system provider stays
      // registered by default and backs "Pay by invoice". Which provider a region offers is set per region.
      resolve: "@medusajs/medusa/payment",
      options: {
        providers: [
          {
            resolve: "./src/modules/paypal",
            id: "paypal",
            options: {
              clientId: process.env.PAYPAL_CLIENT_ID,
              clientSecret: process.env.PAYPAL_CLIENT_SECRET,
              apiBase: process.env.PAYPAL_API_BASE || "https://api-m.sandbox.paypal.com",
            },
          },
          { resolve: "./src/modules/cod", id: "cod" },
        ],
      },
    },
    {
      resolve: "@medusajs/medusa/file",
      options: {
        providers: [
          { resolve: "@medusajs/medusa/file-local", id: "local", options: { backend_url: fileBackendUrl } },
        ],
      },
    },
  ],
})
