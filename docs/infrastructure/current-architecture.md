# Current architecture (as audited on 2 December 2026)

Part of the [production readiness audit](production-readiness-audit.md). This document records what exists today:
the components, where they run, and how they connect. It contains no recommendations. Those are in
[target-production-architecture.md](target-production-architecture.md).

> The diagrams in this document were drafted with AI assistance. Review them carefully before relying on them.

## Evidence labels

| Label | Meaning |
|---|---|
| **V-repo** | Verified in the repository, at local `HEAD` (`446f206`) or at the deployed commit `origin/main` (`0ca4c1f`) |
| **V-live** | Verified on 2 Dec 2026 by a read-only request to the hosted service or a read-only provider API call |
| **Docs** | Stated in project documentation; not independently verified |
| **Unverified** | Could not be checked from here (no dashboard access) |

## 1. The most important fact: three different versions exist

| Version | Where | What it contains | Evidence |
|---|---|---|---|
| **Deployed** | GitHub `main` = `0ca4c1f` (4 Nov 2026) | PoC before Phase 0 hardening: no rate limits, no Redis support, PayPal can trust the browser's report, demo passwords published, cookies without `Secure` | V-repo, V-live |
| **Committed locally** | `HEAD` = `446f206` (17 Nov 2026), 13 commits ahead of `origin/main`, never pushed | Phase 0 hardening and Phase 1 catalog, Redis-ready config, file module | V-repo |
| **Working tree** | Uncommitted changes: 47 modified and 43 untracked paths | Phase 2 storefront, search module, reviews, wishlist, scheduled job | V-repo |

Both hosted services were built from `0ca4c1f`:

- **Vercel:** the project's only deployment, `dpl_CRgq…`, has `githubCommitSha = 0ca4c1f`. Verified through the Vercel API (V-live).
- **Render:** the live `/marketplace/storefront-config` response has no `payments` field. Commit `b24ba35` added that field, so the live backend predates it (V-live).

Most security work described in the README and in `docs/SECURITY_REVIEW.md` is **not live**.

## 2. Current architecture diagram (hosted)

```mermaid
flowchart LR
  subgraph Users
    B["Browser: shopper / vendor"]
    A["Browser: admin"]
  end

  subgraph Vercel["Vercel (Hobby, Git-connected, function region sin1)"]
    SF["Next.js 16 storefront<br/>shop + /vendor portal<br/>server components + server actions<br/>httpOnly cookies: mp_token, mp_vendor_token, mp_cart_*"]
  end

  subgraph Render["Render (free web service, Singapore)"]
    BE["Medusa 2.22.1 backend, one Node process<br/>Store / Vendor / Admin APIs<br/>Admin dashboard at /app<br/>in-memory event bus, workflow engine, locks, cache<br/>static /health"]
  end

  subgraph Neon["Neon (free tier, AWS ap-southeast-1) [Docs]"]
    PG[("PostgreSQL 17<br/>direct connection, TLS verified")]
  end

  PP["PayPal Sandbox API<br/>(external, optional)"]
  GH["GitHub repo (private)<br/>main → auto-build"]

  B -->|HTTPS| SF
  B -.->|PayPal JS SDK in browser| PP
  SF -->|"HTTPS, server-side only<br/>publishable key + bearer JWT"| BE
  A -->|HTTPS /app, session cookie| BE
  BE -->|TLS, sslmode=require| PG
  BE -.->|"verify capture only if secret set [Unverified]"| PP
  GH -->|push to main| SF
  GH -->|push to main| BE

  classDef missing stroke-dasharray: 5 5
```

What the diagram leaves out, because none of it exists in the hosted environment:

- Redis
- Background worker
- Object storage or CDN for media
- Email provider
- Error tracking
- Uptime monitoring
- CI pipeline
- Staging environment
- Payment webhooks

## 3. Local development architecture

```mermaid
flowchart LR
  subgraph Host["Developer machine (Windows)"]
    SFL["Storefront: next dev :8000"]
    BEL["Medusa: medusa develop :9100<br/>files written to backend/static"]
    E2E["Playwright e2e"]
  end
  subgraph Compose["Docker Compose: infra/docker-compose.yml (127.0.0.1 only)"]
    PGL[("postgres:17.6-alpine :5434")]
    RL[("redis:7.4-alpine :6380, AOF on")]
    MP["mailpit :1025 / :8025"]
  end
  PGN[("Fallback: native PG 17 via postgres/pg.js :5433")]
  SFL --> BEL
  E2E --> SFL
  BEL --> PGL
  BEL -->|"REDIS_URL (optional)"| RL
  BEL -.-> PGN
```

Mailpit runs locally, but **no Medusa notification or email module is configured** (`backend/medusa-config.ts`).
Nothing sends mail to it.

## 4. Infrastructure inventory

Status key:

- **Hosted:** used in the hosted environment.
- **Local:** local development only.
- **Configured, unused:** set up somewhere but not used where it would matter.
- **Missing:** not implemented anywhere.

| # | Component | Role | Status | Evidence |
|---|---|---|---|---|
| 1 | Medusa 2.22.1 backend (Node 24) | Store, vendor and admin APIs, workflows, admin UI | **Hosted** (Render free, `0ca4c1f`) | `render.yaml`, V-live |
| 2 | Next.js 16.4 storefront and vendor portal | Shop and `/vendor`. Server actions call the backend server-side. | **Hosted** (Vercel Hobby, `0ca4c1f`) | Vercel API, V-live |
| 3 | Medusa admin dashboard | Served by the backend at `/app` | **Hosted**, public | `medusa-config.ts` |
| 4 | PostgreSQL 17 | System of record | **Hosted** on Neon free (Docs). **Local** via Compose or `postgres/pg.js`. | `DEPLOY-RENDER.md` |
| 5 | Redis | Event bus, workflow engine, locking, caching, rate-limit counters | **Local only**. Code at `HEAD` supports it through `REDIS_URL`. Deployed code has no Redis support at all. | `medusa-config.ts` (both versions) |
| 6 | Background worker | `MEDUSA_WORKER_MODE=worker` | **Configured, unused**: code at `HEAD` supports it, no service defined | `medusa-config.ts`, `render.yaml` |
| 7 | Scheduled job `rebuild-search-index` (every 15 min) | Search read-model safety net | **Local / working tree only** | `src/jobs/rebuild-search-index.ts` (untracked) |
| 8 | Subscriber `search-index` | Incremental search refresh | **Local / working tree only** | `src/subscribers/search-index.ts` (untracked) |
| 9 | File module (`file-local`) | Generated product SVGs under `backend/static` | **Local** (`HEAD`). Not in the deployed version. **Would be ephemeral on Render.** | `medusa-config.ts`, `backend/.gitignore` |
| 10 | PayPal provider (sandbox only) | Browser capture, server verification when a secret is set | **Hosted** (`PAYPAL_CLIENT_SECRET` on Render: Unverified) | `modules/paypal/service.ts` |
| 11 | Cash on delivery and invoice providers | Authorise-only | COD at `HEAD` only. Invoice is hosted. | `medusa-config.ts` |
| 12 | Payment webhooks | Reconcile captures and refunds | **Missing**: `getWebhookActionAndData` returns `NOT_SUPPORTED` | `paypal/service.ts:205` |
| 13 | Email / notifications | Password reset, order emails | **Missing** (Mailpit local only, no provider module) | `medusa-config.ts` |
| 14 | Rate limiting and lockout | Auth, registration, checkout | **Local (`HEAD`) only**. Memory store without Redis. | `src/api/rate-limit/*`, absent at `0ca4c1f` |
| 15 | Health check | Render health probe | **Hosted**, but static: Medusa returns `OK` without checking the database or Redis | `@medusajs/medusa/dist/commands/start.js:245` |
| 16 | Logging | stdout through Medusa's logger | **Hosted** (provider log viewers only) | No drain configured |
| 17 | Error tracking, APM, OpenTelemetry | None | **Missing** (`backend/instrumentation.ts` is fully commented out) | V-repo |
| 18 | Uptime monitoring and alerting | None | **Missing** | V-repo; no config found |
| 19 | CI (GitHub Actions) | None | **Missing**: no `.github/` directory | V-repo |
| 20 | Branch protection | None | **Missing**: private repository on the GitHub Free plan, where the API answers 403 | V-live (`gh api`) |
| 21 | Staging environment | None | **Missing**. Vercel preview env vars point at the production backend. | Vercel API |
| 22 | Docker | Local supporting services only. No app Dockerfile. | **Local** | `infra/docker-compose.yml` |
| 23 | Tests | Unit, about 53 HTTP integration cases, 6 Playwright cases | **Local only**, never run automatically | `backend/integration-tests`, `e2e/` |
| 24 | Custom domain, DNS, WAF | `*.vercel.app` and `*.onrender.com` only | **Missing**. The Vercel firewall config could not be read (Unverified). | Vercel API |
| 25 | Backups | Neon's built-in history window | **Hosted** if the Neon free plan is used (Docs): a 6-hour window, never tested. Local `postgres/backups/` covers the local database only. | Neon docs |

## 5. Request and data flow

1. **Every storefront page render** (server component, function region `sin1`):
   - `GET /marketplace/storefront-config` with `cache: "no-store"`.
   - `GET /store/customers/me` when a token cookie exists.
   - Then the page's own data calls.

   The browser never calls the backend directly. The PayPal JS SDK is the only exception.
2. **Sign-in:** the server action calls `/auth/customer/emailpass` and stores the JWT in an httpOnly cookie, `mp_token`. The cookie has no
   `maxAge`. At `0ca4c1f` the cookie also lacks the `Secure` flag; `HEAD` adds it for production builds.
3. **Checkout** runs synchronously in one request, `POST /store/marketplace/checkout`:
   1. Shipping and payment session.
   2. `completeCartWorkflow`.
   3. Split by vendor.
   4. `routeOrderToVendorsWorkflow`, which calls the mock or portal adapters in the same request.

   PayPal is captured **in the browser before** the order exists.
4. **Admin:** the browser talks to the backend `/app` and `/admin/*` with a Medusa session cookie. Sessions live in process memory when
   Redis is absent, so they are lost on every restart or sleep (Docs: `DEPLOY-RENDER.md`).

## 6. Hosting facts verified live (read-only, 2 Dec 2026)

| Check | Result |
|---|---|
| Backend `/health` | 200 in 0.58 s (the instance was awake) |
| Backend response headers | Behind Cloudflare (Render edge). `x-powered-by: Express`. **No HSTS, CSP, X-Frame-Options or X-Content-Type-Options.** |
| Storefront response headers | HSTS `max-age=63072000; includeSubDomains; preload` (Vercel default). `X-Powered-By: Next.js`. **No CSP or X-Frame-Options.** |
| Storefront function region | `sin1` (Singapore), in the same region as the Render service. Good. |
| Hosted `/login` | Lists "Demo shopper logins" (`demo-buyer-*`). The demo passwords are published in the README at the deployed commit. Logging in was **not** attempted. |
| Vercel project | Git-connected to `main`. One production deployment. SSO protection set to `all_except_custom_domains`. No password protection. Env vars `MEDUSA_BACKEND_URL` and `NEXT_PUBLIC_PAYPAL_CLIENT_ID`, both targeting production **and preview**. |
| GitHub repository | Private, default branch `main`, no branch protection available on the current plan |

## 7. What could not be verified

- **Render dashboard:**
  - actual env var values (CORS, PayPal secret)
  - instance plan and autoscaling
  - auto-deploy toggle
  - log retention
  - notification settings
- **Neon dashboard:**
  - plan and history window
  - compute size
  - IP allow list
  - roles
  - whether the database holds anything other than demo data
- **Vercel:** firewall and WAF rules (the API answered 403/404), usage and spend limits, team members.
- **PayPal developer app settings:** which other projects share the sandbox app.
