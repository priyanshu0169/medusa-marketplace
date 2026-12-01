# Deployment

## Current demo hosting

| Part | Host | Notes |
|---|---|---|
| Backend and Medusa Admin | Render free web service (Singapore) | Defined in [`render.yaml`](../render.yaml): builds `backend/`, runs migrations once per deploy, starts the compiled server, never seeds |
| Database | Neon free tier, PostgreSQL 17 | Direct (non-pooled) connection string with `sslmode=require` |
| Storefront | Vercel | Next.js app from `storefront/` |

Step-by-step instructions: [DEPLOY-RENDER.md](../DEPLOY-RENDER.md).

The hosted demo runs the legacy demo fixture (`npm run seed:legacy`) on an earlier build. It doesn't use Redis, so
admin sessions end when the free instance sleeps or redeploys.

### Demo deployment checklist

- `JWT_SECRET` and `COOKIE_SECRET`: random values (the blueprint generates them).
- `STORE_CORS`, `AUTH_CORS`, `ADMIN_CORS`: exact origins, comma-separated, no trailing slash.
- `DEMO_MODE` is never set on the hosted storefront.
- Seed only with `seed:legacy` or `seed`, from a trusted machine; non-local seeds get random passwords.
- Create the admin user with a strong password, not a documented demo one.
- PayPal (optional): sandbox credentials from your own PayPal developer account.

## Target production topology (planned)

Phase 7 work, not built yet. The full plan, covering environment variables, migrations, backups, CORS, auth, payments,
health checks, logging, rollback and a security checklist, is in [DEPLOYMENT_PLAN.md](DEPLOYMENT_PLAN.md).

In summary:
- Medusa split into a server instance and a worker instance (`MEDUSA_WORKER_MODE=server|worker`), sharing managed
  PostgreSQL and managed Redis.
- Storefront and, from Phase 4, a separate vendor portal app on their own domains.
- Object storage for product images instead of the local File provider.
- Razorpay webhooks for payment reconciliation, proxy-aware rate limiting, backups with restore tests, and
  monitoring.
