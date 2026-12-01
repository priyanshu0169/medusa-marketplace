# Deployment plan

Date: 2026-11-05 · Status: **plan only. Nothing is deployed until you instruct it.** Revision 2 removes the AI service and vector database
(the RAG chatbot is deferred) and PayPal.

The existing `render.yaml` and `DEPLOY-RENDER.md` (PoC backend on Render's free plan + Neon) stay as they are until the deployment phase.
The only exception is the demo-password wording changed by Phase 0 (S5). This plan describes what changes then.

> The diagram in this document was drafted with AI assistance. Review it carefully before relying on it.

---

## 1. Target topology

```
 Vercel                                   Render                                     Neon (Singapore)
 ┌─────────────────────────┐   HTTPS   ┌───────────────────────────────┐   TLS   ┌──────────────────────────┐
 │ storefront   (shop)     │──────────▶│ medusa-server  (web, admin)   │────────▶│ db nexamart (PG 17)      │
 │ vendor-portal           │──────────▶│ medusa-worker  (background)   │────────▶└──────────────────────────┘
 └─────────────────────────┘           │ key-value (Redis-compatible)  │
                                        └───────────────────────────────┘
   Email: Resend/SendGrid · Files: S3-compatible bucket · Payments: Razorpay (test → live only after approval)
   Future (not deployed): external RAG chatbot, see RAG_ARCHITECTURE.md §6
```

## 2. Infrastructure requirements

| Component | Proposed plan/size | Why |
|---|---|---|
| `medusa-server` | Render web service, **Standard (2 GB)** | Medusa recommends ≥ 2 GB per deployment; the PoC measured ~400–440 MB idle on 512 MB |
| `medusa-worker` | Render background worker, Standard | Subscribers, scheduled jobs (SLA, ledger release, payouts, metrics), routing |
| Redis | Render Key Value or another managed Redis | Event bus, workflow engine, locking, caching, sessions, **rate limits** |
| PostgreSQL | Neon, PG17, Singapore; database `nexamart` | Medusa data |
| Storefront, vendor portal | Two Vercel projects | Server Components and server actions; secrets only in server env |
| Email | Resend or SendGrid | Transactional email (password reset, order updates) |
| Files | S3-compatible bucket, private ACL + CDN for public images | Product images public; vendor documents private |
| Observability | Error tracking (e.g. Sentry) + log drain + uptime checks | §10 |

Free tiers fit only a short demo: 512 MB, sleep after 15 minutes, no worker.

## 3. Environment variables

| Service | Variables (entered in the provider dashboards, never committed) |
|---|---|
| medusa-server & medusa-worker | `NODE_ENV=production`, `NODE_VERSION=24`, `MEDUSA_WORKER_MODE` (`server` / `worker`), `DISABLE_MEDUSA_ADMIN` (worker: `true`), `DATABASE_URL` (Neon direct), `REDIS_URL`, `JWT_SECRET`, `COOKIE_SECRET`, `STORE_CORS`, `ADMIN_CORS`, `AUTH_CORS`, `MEDUSA_BACKEND_URL`, `RATE_LIMIT_*`, `TRUST_PROXY=true`, `FILE_*` / `S3_*`, `RESEND_API_KEY` or `SENDGRID_API_KEY`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `DEMO_MODE=false`, `MEDUSA_DISABLE_TELEMETRY=true` |
| storefront | `MEDUSA_BACKEND_URL`, `NEXT_PUBLIC_RAZORPAY_KEY_ID`, `DEMO_MODE=false` |
| vendor-portal | `MEDUSA_BACKEND_URL`, `DEMO_MODE=false` |

`JWT_SECRET` and `COOKIE_SECRET` are random values of at least 32 bytes, rotated by redeploying with new values. PayPal variables are not used after Phase 3.

## 4. Database migrations

- **Pre-deploy step:** `npx medusa db:migrate --execute-safe-links`, on a paid Render plan. The free-plan build-step workaround in today's `render.yaml` goes away.
- **Expand/contract:**
  1. A release only adds tables and columns.
  2. The next release switches reads.
  3. A later release removes old columns.
  The previous release therefore keeps working against the new schema.
- **Rehearsal:** every migration is applied first to a **Neon branch** copied from production.

## 5. Backup and recovery

- **Neon:**
  - Point-in-time restore within the plan's history window. Record the window for the chosen plan.
  - A named branch before every production migration (`pre-release-<version>`).
- **Logical backups:** nightly `pg_dump` to the private bucket, kept 30 days. A monthly restore test into a branch.
- **Files:** bucket versioning on.
- **Targets for the pilot stage:** RPO ≤ 24 h, RTO ≤ 4 h. Tighten before real commerce.

## 6. CORS configuration

| Variable | Value |
|---|---|
| `STORE_CORS` | `https://<shop-domain>,https://<vendor-domain>` |
| `AUTH_CORS` | `https://<shop-domain>,https://<vendor-domain>,https://<backend-domain>` |
| `ADMIN_CORS` | `https://<backend-domain>` |

The format is comma-separated origins with `https://`, no path and no trailing slash. Vercel preview URLs are allowed only on a staging
backend. A future chatbot origin is added when that integration is approved.

## 7. Authentication configuration

- `JWT_SECRET` and `COOKIE_SECRET` are required; Medusa refuses to start without them, and the config has no fallbacks.
- Tokens live in HTTP-only, `Secure`, `SameSite=Lax` cookies. Admin sessions are stored in Redis.
- **Rate limits and lockout:**
  - Active, using the Redis store.
  - `TRUST_PROXY=true` behind Render's proxy, so limits key on the client IP and not the proxy's.
- **Demo mode off:** `DEMO_MODE=false`. No demo logins are listed, and documented demo passwords are never seeded into a non-local database.
- **Admin users:** created with the CLI and strong passwords; staff roles assigned on least privilege (Phase 6).
- **Password reset emails** use the production provider and production links (Phase 2).

## 8. Payment provider configuration

- Razorpay **test mode** until a separate go-live decision. Live keys need merchant approval and legal review.
- Webhook URL `https://<backend-domain>/hooks/razorpay`, with the signature secret set. Webhooks reconcile captures, failures and refunds.
- **COD:** captured when the vendor marks the shipment delivered.
- **Future AI integration:** not deployed. See [RAG_ARCHITECTURE.md §6](RAG_ARCHITECTURE.md) for what it would add (its own service, its own secrets, an optional pgvector database).

## 9. Health checks

| Service | Endpoint | Checks |
|---|---|---|
| medusa-server | `GET /health` (Medusa) | Process up |
| medusa-worker | heartbeat key in Redis | Updated every minute by a scheduled job; alert if stale for more than 5 minutes |
| storefront, vendor-portal | `GET /api/health` | Backend reachable |

## 10. Logging and monitoring

- Structured JSON logs with request ids through a Render log drain. PII (email, phone, address) is redacted.
- Error tracking with release tags.
- Alerts:
  - 5xx rate above 2% for 5 minutes.
  - Checkout failure spike.
  - `needs_review` suborders above 0 for 30 minutes.
  - SLA-expired suborders.
  - Payout run failures.
  - Razorpay webhook signature failures.
  - Rate-limit spikes, as a sign of credential stuffing.
  - Stale worker heartbeat.
  - Database connections above 80%.
- Uptime checks on the shop, vendor portal and backend health endpoints.

## 11. Rollback procedure

1. **Application:** redeploy the previous release (Render) and use Vercel's instant rollback. Additive schema changes keep the old release working.
2. **Bad migration:** restore the `pre-release-<version>` Neon branch.
   - Writes made since the branch was taken are lost unless they are re-applied.
   - Decide within the release's 30-minute watch window, with checkout monitored.
3. **Feature flags** in `platform_setting` switch off reviews, Q&A or Razorpay without a deploy. COD stays available.

## 12. Production security checklist

- [ ] All audit findings S1–S11 closed with tests ([PROJECT_AUDIT.md §6](PROJECT_AUDIT.md), [SECURITY_REVIEW.md](SECURITY_REVIEW.md)).
- [ ] `DEMO_MODE=false` everywhere. No documented demo passwords in the production database; demo data either absent or labelled and isolated.
- [ ] Payments verified server-side against the provider API. Webhooks signature-checked. No client-reported payment status trusted.
- [ ] Secrets only in provider dashboards. No secret in any `NEXT_PUBLIC_*` variable. `.env*` files git-ignored.
- [ ] HTTPS, HSTS, CSP, X-Frame-Options and Referrer-Policy on both Next.js apps.
- [ ] CORS limited to production origins.
- [ ] Rate limits and lockout verified behind the proxy (`TRUST_PROXY`).
- [ ] Vendor isolation and staff permission matrix suites green against staging.
- [ ] `npm audit` reviewed; Medusa and Next.js on patched versions.
- [ ] Backups and a restore test documented; Neon branch created before the release.
- [ ] Logs sampled for PII and secrets.
- [ ] Legal review of simulated GST/TCS/TDS labels, consumer-protection display rules and payment terms before handling real money.
