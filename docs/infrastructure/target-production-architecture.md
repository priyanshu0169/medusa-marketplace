# Target production architecture

Part of the [production readiness audit](production-readiness-audit.md). This document proposes a design and
implements nothing. It builds on the existing stack: Medusa, Next.js, Render, Vercel and Neon. It agrees with
[docs/DEPLOYMENT_PLAN.md](../DEPLOYMENT_PLAN.md) and refines it where this audit found gaps.

> The diagrams in this document were drafted with AI assistance. Review them carefully before relying on them.

## 1. Design principles

1. **Evolve the existing stack instead of replacing it.** Render, Vercel and Neon are adequate for a small commercial launch once
   the plans are upgraded. Kubernetes, microservices and multi-cloud are not justified at this scale.
2. **Make the system stateless before scaling it.** Move everything that today lives in process memory or on local disk into
   managed stores:
   - Redis: events, workflows, locks, sessions, rate limits.
   - Object storage: media.
   - Postgres: the system of record.
3. **Deploy only what Git says.** Production builds only from a protected `main`, after CI passes, through staging.
4. **Recoverability before features.** Backups, restore tests and rollback paths exist before real customer data exists.
5. **Use the platform's built-in tools first.** Render and Vercel metrics and logs, plus one error tracker and one uptime monitor.

## 2. Proposed production architecture (Tier 2: small production launch)

```mermaid
flowchart LR
  subgraph Users
    U["Shopper / vendor browser"]
    AD["Admin browser"]
  end

  DNS["Custom domain + DNS<br/>shop.example / api.example"]

  subgraph Vercel["Vercel Pro (function region sin1)"]
    SF["Next.js storefront + vendor portal<br/>CSP, security headers<br/>/api/health"]
    VFW["Vercel Firewall / bot rules"]
  end

  subgraph Render["Render (Singapore, private network)"]
    WEB["medusa-server (web, Standard 2 GB)<br/>MEDUSA_WORKER_MODE=server<br/>admin /app<br/>/health + /ready (DB + Redis)"]
    WRK["medusa-worker (background worker)<br/>MEDUSA_WORKER_MODE=worker<br/>subscribers, scheduled jobs, heartbeat"]
    KV[("Render Key Value (Redis)<br/>private network only<br/>events, workflows, locks, cache,<br/>sessions, rate limits")]
  end

  subgraph Neon["Neon (Launch/Scale, ap-southeast-1)"]
    PG[("PostgreSQL 17 primary<br/>PITR ≥ 7 days<br/>pre-release branches")]
  end

  OBJ[("S3-compatible object storage<br/>public product images via CDN<br/>private vendor documents<br/>versioning on")]
  BK[("Backup bucket, separate account<br/>nightly pg_dump, 30-day retention")]
  PAY["Payment provider (Razorpay, per roadmap D10)<br/>server-side orders + signed webhooks"]
  MAIL["Transactional email (Resend / SendGrid)"]
  OBS["Sentry (errors, releases)<br/>uptime monitor<br/>log drain"]
  GH["GitHub: protected main<br/>Actions CI → staging → approval → prod"]

  U --> DNS --> VFW --> SF
  AD --> DNS --> WEB
  SF -->|HTTPS server-side| WEB
  WEB --> KV
  WRK --> KV
  WEB -->|TLS| PG
  WRK -->|TLS| PG
  WEB --> OBJ
  U -->|images| OBJ
  WEB --> PAY
  PAY -->|signed webhooks| WEB
  WRK --> MAIL
  WEB -.-> OBS
  WRK -.-> OBS
  SF -.-> OBS
  WRK -->|nightly dump| BK
  GH --> SF
  GH --> WEB
  GH --> WRK
```

## 3. Differences from the current architecture

| Area | Current | Target | Why |
|---|---|---|---|
| Release source | Hosted code is 13 commits behind local `HEAD`, plus uncommitted work | Protected `main`, CI gates, staging, then production | Hosted behaviour must match reviewed code |
| Backend compute | One free 512 MB instance that sleeps after 15 min | Standard (2 GB) web instance plus a separate worker | Medusa memory needs, no cold starts, background work isolated |
| Redis | None in hosted. Event bus, workflows, locks and sessions live in memory. | Managed Key Value on the private network | Survive restarts, enable more than one instance, shared rate limits |
| Media | Deployed: none. `HEAD`: local disk (ephemeral on Render). | S3-compatible bucket with a CDN | Durable files that work across instances |
| Payments | PayPal sandbox, captured in the browser, no webhooks | Server-created orders, signed webhooks, reconciliation job | Money must never depend on the browser reporting success |
| Email | None | Transactional provider | Password reset, order and vendor notifications |
| Database | Neon free, 6-hour history, migrations run in the build step | Paid Neon plan, PITR of 7 days or more, migrations in a pre-deploy step, pre-release branch | Recoverability and safe migrations |
| Environments | Local and "prod" only. Previews hit the production backend. | Local, test (CI), staging, production | No path from a non-production environment to production data |
| Observability | Provider log viewers, static `/health` | Sentry, uptime checks, log drain, readiness endpoint, alerts | Failures must be detected before customers report them |
| Edge | No custom domain. Backend sends no security headers. | Custom domains, CSP and headers, Vercel firewall | Browser hardening and abuse control |

## 4. Component responsibilities

| Component | Responsibilities | Must not |
|---|---|---|
| Storefront (Vercel) | Rendering, server actions, cookie handling, CSP | Hold secrets in `NEXT_PUBLIC_*` variables; call the admin API |
| `medusa-server` | Store, vendor and admin HTTP APIs; admin UI; synchronous workflows | Run scheduled jobs or subscribers (`workerMode=server`) |
| `medusa-worker` | Subscribers, scheduled jobs (search rebuild, SLA expiry, reconciliation), outbound email, heartbeat | Accept public HTTP traffic |
| Key Value (Redis) | Event bus, workflow engine state, locks, cache, admin sessions, rate-limit counters | Be reachable from the internet; be the only copy of business data |
| Neon Postgres | System of record | Accept connections from non-production environments using production credentials |
| Object storage | Product images (public, read through the CDN) and vendor documents (private, signed URLs) | Serve private documents publicly |
| Sentry, uptime monitor, log drain | Detection and diagnosis | Receive PII or secrets: scrub emails, tokens and addresses |

## 5. Network architecture

| Service | Public? | Reached by | Notes |
|---|---|---|---|
| Storefront | Public | Internet | Vercel edge with HSTS (already on), CSP and firewall rules |
| Backend `/store/*`, `/auth/*`, `/vendors/*` | Public | Storefront functions. The browser only needs these for PayPal or Razorpay callbacks. | Keep public: Vercel functions are not on Render's private network |
| Backend `/admin/*`, `/app` | Public today; **restrict** | Admin staff | Options, cheapest first: strong unique passwords plus rate limits (Phase A); a separate admin hostname plus Cloudflare Access or an IP allow list (Phase C/D); MFA when Medusa supports it or through an access proxy |
| `/health`, `/ready` | Public, no sensitive data | Render, uptime monitor | `/ready` returns only up/down |
| Webhook routes | Public | Payment provider | Signature verification is mandatory; optionally allow-list the provider's IPs |
| Key Value (Redis) | **Private only** | `medusa-server`, `medusa-worker` | Render private network. No public endpoint. |
| Neon Postgres | Public endpoint, TLS and password | Backend services, migration job, backup job | Enable Neon's IP allow list if the plan offers it. Render egress IPs are shared, so the allow list is defence in depth only. |
| Object storage | Public read for images only | CDN | Private bucket or prefix for documents |

## 6. Data flow (target)

1. **Browse:**
   - Storefront functions call the backend.
   - `storefront-config` is cached for about 60 s in the function using Next.js caching (see the Next 16 docs in
     `storefront/node_modules/next/dist/docs/` before choosing the API).
   - Images load from the CDN.
2. **Checkout:**
   1. The storefront asks the backend to create a payment order.
   2. The backend creates it with the provider, server-side.
   3. The buyer approves.
   4. The backend verifies or captures the payment, and the order is created inside the same workflow.
   5. A provider webhook later confirms the payment and reconciles it.
   6. Vendor routing runs as a workflow step. Slow vendors are retried asynchronously by the worker.
3. **Events:** the server emits to Redis. The worker consumes and sends email, refreshes the search index and runs SLA checks.
4. **Backups:**
   - Neon PITR runs continuously.
   - A worker or cron job writes a nightly `pg_dump` to a separate bucket.
   - A Neon branch is created before every migration.

## 7. Deployment architecture

See [deployment-strategy.md](deployment-strategy.md). In summary:

1. Pull request.
2. CI.
3. Merge to protected `main`.
4. Automatic staging deploy and smoke test.
5. Manual approval.
6. Production deploy: backend pre-deploy migration first, then backend, then storefront.
7. Post-deploy health check, with rollback by redeploying the previous image or deployment.

## 8. Environment architecture

| Environment | Backend | Database | Redis | Storefront | Payments | Data |
|---|---|---|---|---|---|---|
| Local | `medusa develop` | Compose PG (`127.0.0.1:5434`) | Compose Redis (`6380`) | `next dev` | Sandbox or test keys | Seeded demo data with documented passwords (`DEMO_MODE=true` allowed) |
| Test (CI) | Medusa test runner | Throwaway PG service container | Redis service container | `next build` only | Mocked | Fixtures |
| Staging | Render (Starter) | Neon **branch** or a separate project, never the production branch | Separate Key Value (free or Starter) | Vercel **preview** env pointing to the staging backend | Sandbox or test keys only | Synthetic or anonymised data, random passwords |
| Production | Render Standard: web plus worker | Neon production project | Production Key Value | Vercel production | Live keys after go-live approval | Real data |

Guard rails:

- Production credentials exist only in production service env vars.
- Vercel `MEDUSA_BACKEND_URL` is scoped per environment.
- Backend start-up refuses to run when one of these combinations appears:
  - `NODE_ENV=production` with `DEMO_MODE=true`;
  - a live payment key on a non-production `APP_ENV`;
  - a sandbox payment key on production after go-live.

## 9. Backup and disaster-recovery architecture

See [disaster-recovery.md](disaster-recovery.md). There are three layers:

1. Neon PITR: 7 days on Launch, up to 30 on Scale.
2. A nightly logical dump to a bucket in a different provider account.
3. Object-storage versioning for media.

Restores are tested monthly into a Neon branch.

## 10. Monitoring and observability architecture

| Signal | Tool | Minimum for launch |
|---|---|---|
| Errors (backend and storefront) | Sentry (free or Team) with release tags | Yes |
| Uptime | Better Stack, UptimeRobot or similar (free tier) on storefront `/`, backend `/health` and `/ready` | Yes |
| Logs | Render and Vercel log viewers, plus a log drain for retention when the plan allows | Yes (drain recommended) |
| Infrastructure metrics | Render metrics (CPU, memory, restarts), Neon monitoring, Key Value metrics | Yes (built in) |
| Worker liveness | Heartbeat key written every minute; alert when stale for more than 5 min | Yes once the worker exists |
| Business signals | Checkout failure rate; `needs_review` suborders; payment and webhook failures; spikes in rate-limit 429s | Yes, as Sentry alerts or log-based alerts |
| Tracing | OpenTelemetry (`backend/instrumentation.ts`) | Not for launch; Tier 3 |
| Prometheus / Grafana | None | **Unnecessary** at this scale |

## 11. Proposed changes: why, cost and timing

| Change | Problem solved | Complexity | Monthly cost impact (estimate) | Before launch? |
|---|---|---|---|---|
| Release hardened code through a reviewed PR | Hosted code lacks the security fixes | Low | $0 | **Yes (now)** |
| Rotate demo credentials; new production database | Public credentials; demo data mixed with real data | Low | $0 | **Yes** |
| Paid Render web (Standard) + worker | Sleep, 512 MB, no background isolation | Low | +$32–50 | **Yes** |
| Render Key Value | In-memory state lost on restart; per-instance rate limits | Low | +$10 | **Yes** |
| Object storage + CDN | Media lost on deploy, wrong URLs | Medium | +$0–5 | **Yes** (before vendor uploads) |
| Neon paid plan, PITR ≥ 7 d, nightly dump | 6-hour recovery window, no off-site copy | Low–Medium | +$15–30 | **Yes** |
| CI gates + branch protection | Untested code reaches production | Medium | $0 (Actions minutes on a private repo; branch protection needs GitHub Pro at $4/month or a public repo) | **Yes** |
| Staging environment | No safe place to test migrations and deploys | Medium | +$7–20 | **Yes** |
| Sentry + uptime + alerts | Failures are invisible | Low | $0–26 | **Yes** |
| Security headers / CSP / firewall | Clickjacking, XSS blast radius, bots | Low–Medium | $0 | **Yes** |
| Transactional email | No password reset or notifications | Medium | $0–20 | **Yes** (functional blocker) |
| Server-side payments + webhooks | Browser-trusted payments, orphaned captures | High | Provider fees only | **Yes** (before real payments) |
| Vercel Pro | Hobby forbids commercial use | Low | +$20 | **Yes** (commercial launch) |
| Readiness endpoint | Static health check hides database and Redis outages | Low | $0 | **Yes** |
| Restricted admin access | Public admin with known email format | Medium | $0–10 | Recommended |
| OpenTelemetry tracing, multiple instances, read replica | Scale and diagnosis | Medium–High | +$100s | No (Tier 3) |
