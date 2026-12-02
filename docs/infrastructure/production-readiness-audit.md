# NexaMart: production infrastructure and architecture readiness audit

| | |
|---|---|
| **Date** | 2 December 2026 |
| **Scope** | Infrastructure, deployment, security posture, reliability, recoverability, scalability, cost |
| **Repository state audited** | Local `HEAD` `446f206` plus the uncommitted working tree; deployed commit `origin/main` `0ca4c1f` |
| **Method** | Code and configuration review; read-only requests to the hosted services; read-only Vercel API and GitHub API calls; `npm audit` |
| **Changes made** | None to code, configuration, cloud resources, Git remotes or data. This report and its companion documents are the only new files. |

> The diagrams in this report and its companion documents were drafted with AI assistance. Review them carefully before relying on them.
> This audit is an assessment indicator, not a certification or proof of production readiness.

**Companion documents**

| Document | Contents |
|---|---|
| [current-architecture.md](current-architecture.md) | Current diagrams, full infrastructure inventory, live verification results |
| [target-production-architecture.md](target-production-architecture.md) | Target diagram, components, network, environments, monitoring, change justification |
| [deployment-strategy.md](deployment-strategy.md) | Current deploy process, target CI/CD pipeline, migration and rollback policy |
| [disaster-recovery.md](disaster-recovery.md) | Scenario analysis, backup policy, RPO/RTO, restore testing, incident response |
| [production-roadmap.md](production-roadmap.md) | Phases A–F with tasks and acceptance criteria; 15 proposed OpenSpec changes |

Evidence labels used throughout:

| Label | Meaning |
|---|---|
| **V-repo** | Verified in the repository |
| **V-live** | Verified against the hosted service or provider API on 2 Dec 2026, read-only |
| **Docs** | Stated in project docs, not independently verified |
| **Inferred** | Reasoned from verified facts |
| **Unverified** | No dashboard access |

---

## 1. Executive summary

NexaMart is a well-structured Medusa 2 and Next.js 16 codebase with security thinking well beyond a typical PoC: ownership checks,
server-side pricing, idempotent vendor routing, rate limiting, PayPal capture verification, and Redis-ready configuration. **The
infrastructure that runs it is a free-tier demo deployment, and the hosted environment does not run that code.**

Headline findings:

1. **The hosted environment is 13 commits behind the repository.**
   - Render and Vercel both build from GitHub `main` at `0ca4c1f` (4 Nov). The Vercel API confirms the deployed SHA. The live backend
     lacks the `payments` field that Phase 0 added.
   - The Phase 0 security hardening is therefore **not live**:
     - rate limits and sign-in lockout;
     - mandatory PayPal verification;
     - buyer views without economics fields;
     - demo-password policy;
     - `Secure` cookies.
   - A large Phase 2 working tree is also uncommitted.
2. **Demo credentials are public and, per the deployed docs, valid on the hosted database.**
   - The hosted `/login` page lists the demo shopper accounts.
   - The README at the deployed commit publishes their passwords.
   - The deployed backend has no sign-in rate limit, and the admin email follows a documented pattern.
3. **The runtime is stateful and fragile.**
   - One free 512 MB Render instance that sleeps after 15 minutes.
   - No Redis, so the event bus, workflow engine, locks and admin sessions live in memory.
   - A static `/health` that can't detect a database outage.
4. **Recoverability is close to zero.**
   - Neon's free-plan history window (6 hours) is the only backup.
   - Migrations run inside the build with no recovery point.
   - There is no off-site copy, no restore procedure, and no restore test.
5. **No delivery safety net.**
   - No CI.
   - No branch protection (private repository on GitHub Free).
   - No staging, and Vercel previews point at the production backend.
   - Every push to `main` goes straight to production.
6. **Missing production capabilities.**
   - No real payment path: PayPal is sandbox-only and captured in the browser, with no webhooks.
   - No email.
   - No durable media storage: the `HEAD` code would write images to Render's ephemeral disk, with `localhost` URLs.
   - No error tracking or alerting.

**Verdict:**

- NexaMart is **not production-ready**. The overall readiness score is **1.2 / 5** (see §15).
- The **Render + Vercel + Neon stack is the right foundation** and doesn't need replacing.
- About **$100–190 per month** of paid plans plus roughly **4–6 weeks** of focused infrastructure work (Phases A–C and E) would make
  a small, real launch defensible. That estimate excludes the payment-provider integration, which is a product change.

## 2. Current infrastructure overview

| Layer | Today (hosted) | Evidence |
|---|---|---|
| Storefront and vendor portal | Next.js 16.4 on **Vercel Hobby**, Git-connected, function region `sin1` | V-live |
| Backend and admin | Medusa 2.22.1 on a **Render free** web service, Singapore, single instance | `render.yaml`, V-live |
| Database | PostgreSQL 17 on **Neon free**, ap-southeast-1, direct connection, TLS with certificate verification | Docs, `medusa-config.ts` |
| Redis | **None** (local Compose only) | V-repo |
| Media | None in the deployed version. `HEAD` uses local disk. | V-repo |
| Payments | PayPal **sandbox** (provider refuses non-sandbox URLs) and invoice | V-repo |
| Email | None | V-repo |
| CI/CD | Platform Git auto-deploy, no CI | V-repo |
| Monitoring | Provider dashboards only | V-repo |

The details and the full 25-item inventory are in [current-architecture.md §4](current-architecture.md#4-infrastructure-inventory).
Summary by status:

| Status | Components |
|---|---|
| **Used in hosted environments** | Medusa backend and admin; Next.js storefront and vendor portal; Neon Postgres; PayPal sandbox; Render static health check; provider logs |
| **Local development only** | Docker Compose (Postgres 17.6, Redis 7.4 with AOF, Mailpit); native Postgres fallback (`postgres/pg.js`); rate limiting; COD; file module; search job and subscriber; integration and e2e tests |
| **Configured but not used** | Redis-backed Medusa modules and the `MEDUSA_WORKER_MODE` / `DISABLE_MEDUSA_ADMIN` switches (code ready, no hosted service); Mailpit (no email module sends to it); `instrumentation.ts` (commented out) |
| **Missing entirely** | CI; branch protection; staging; Redis in hosting; background worker; object storage and CDN; email provider; payment webhooks and reconciliation; error tracking; uptime monitoring; alerting; logical backups; runbooks; custom domains; security headers on the backend; CSP |

## 3. Current architecture diagram

```mermaid
flowchart LR
  B["Shopper / vendor browser"] -->|HTTPS| SF["Vercel Hobby: Next.js storefront + /vendor<br/>(deployed: 0ca4c1f)"]
  A["Admin browser"] -->|HTTPS /app| BE
  B -.->|PayPal JS SDK| PP["PayPal Sandbox"]
  SF -->|"server-side HTTPS<br/>publishable key + JWT"| BE["Render free, Singapore: Medusa 2.22.1<br/>single instance, 512 MB, sleeps after 15 min<br/>in-memory events/workflows/locks/sessions<br/>(deployed: 0ca4c1f)"]
  BE -->|"TLS, certificate verified"| PG[("Neon free: PostgreSQL 17<br/>6 h history window [Docs]")]
  BE -.->|"capture check only if secret set [Unverified]"| PP
  GH["GitHub private repo, main<br/>(no CI, no protection)"] -->|auto deploy| SF
  GH -->|auto deploy + migrate in build| BE
```

Components drawn as absent elsewhere don't exist and are not shown. The local development topology is in
[current-architecture.md §3](current-architecture.md#3-local-development-architecture).

## 4. Target production architecture diagram

```mermaid
flowchart LR
  U["Browser"] --> SF["Vercel Pro: storefront + vendor portal<br/>CSP, firewall, /api/health"]
  AD["Admin"] -->|restricted| WEB
  SF -->|HTTPS| WEB["Render: medusa-server (Standard)<br/>/ready checks DB + Redis"]
  WEB --> KV[("Render Key Value<br/>private network")]
  WRK["Render: medusa-worker<br/>jobs, subscribers, email, heartbeat"] --> KV
  WEB -->|TLS| PG[("Neon Launch/Scale<br/>PITR 7–30 d, pre-release branches")]
  WRK -->|TLS| PG
  WEB --> OBJ[("S3-compatible storage + CDN")]
  U -->|images| OBJ
  WEB <-->|server-side + signed webhooks| PAY["Payment provider"]
  WRK --> MAIL["Email provider"]
  WRK -->|nightly dump| BK[("Backup bucket, separate account")]
  WEB & WRK & SF -.-> OBS["Sentry + uptime + log drain"]
  GH["GitHub: protected main → CI → staging → approval"] --> SF & WEB & WRK
```

The component breakdown, network topology, data flow, environment matrix and per-change justification are in
[target-production-architecture.md](target-production-architecture.md).

**Key differences from today:**

- The deployed code is the reviewed code.
- State moves out of process memory and local disk.
- Background work runs on its own worker.
- Recoverability is layered: PITR, a pre-release branch and an off-site dump.
- CI, staging and approval gates control deployments.
- Payments are server-side and confirmed by webhook.
- Observability is in place.

## 5. Infrastructure inventory

See [current-architecture.md §4](current-architecture.md#4-infrastructure-inventory) for all 25 components with role, status and evidence.

## 6. Detailed audit findings

### 6.1 Infrastructure and hosting

| Topic | Finding | Evidence |
|---|---|---|
| Hosting model | Vercel for the storefront and Render for the backend, a clean frontend/backend separation. Storefront functions (`sin1`) are co-located with the backend (Singapore) and the database (ap-southeast-1). This is good. | V-live |
| Instance sizing | Free, 512 MB. The project's own measurement: about 400–440 MB right after start. Medusa's guidance is 2 GB or more. | `DEPLOY-RENDER.md` |
| Cold starts | The service sleeps after 15 min idle and takes about 1 min to wake. Neon free compute also suspends. | Docs |
| Availability | One instance, no redundancy. Free-tier hours are capped at 750 per month per workspace. | Docs |
| Single points of failure | Every tier: the one backend process; Neon, with no off-site copy; the developer's machine, which holds the only copy of the unpushed work and the only seed procedure | Inferred |
| Private networking | None in use: no Redis or worker exists. Vercel functions reach Render over the public internet, which is acceptable. | V-repo |
| Commercial use | Vercel Hobby is for personal, non-commercial use only. A commercial launch needs Pro. | Vercel docs |

Suitability of the current setup:

| Usage | Suitable? |
|---|---|
| Portfolio and demo | **Yes**, once Phase A is done (release the hardened code, rotate credentials) |
| Small-scale real users | **No**: no Redis, sleeping instance, no backups, no email |
| Initial commercial launch | **No**: Vercel Hobby licence, no real payments, no recovery |
| Growing production traffic | **No** |

**Recommendation:** stay on Render and Vercel. The same providers offer everything needed for Tier 2: paid instances, a background
worker, Key Value, private networking, pre-deploy commands, Vercel Pro and the firewall. Migrating to AWS, GCP or Kubernetes would add
operations burden without solving any problem this audit found.

### 6.2 Database (PostgreSQL)

| Topic | Finding |
|---|---|
| Hosting | Neon free (Docs). The plan, compute size, history window and IP allow list are **unverified**. |
| Connection | A direct (non-pooled) endpoint, by design: PgBouncer transaction pooling conflicts with Medusa migrations and long transactions. This is correct for one instance. |
| Pooling | No pool configured in `medusa-config.ts`, so Medusa/Knex defaults apply. Check the pool size against Neon's per-compute `max_connections` before running more than one instance plus a worker. |
| SSL/TLS | TLS is enforced when `sslmode=require`, with `rejectUnauthorized: true`, so the certificate is verified. Good. |
| Credentials | One database owner role for the app, migrations and manual seeding (`DEPLOY-RENDER.md` §3 seeds from the developer's machine with the production URL). There is no least-privilege role and no separate migration role. |
| Migrations | Medusa module migrations (9 custom files) plus hand-written SQL for the search read model (`pg_trgm`, a GIN index on `tsvector`). Additive by convention. They run in the **build step**, with no pre-migration branch. |
| Rollback | `down()` methods exist but `db:migrate` never runs them, and there is no documented rollback. See [deployment-strategy.md §4–5](deployment-strategy.md). |
| Integrity | Unique constraints back idempotency (`(order_id, vendor_id)` and the idempotency keys). Custom models declare indexes and uniques: catalog-ext 12, engagement 9, marketplace 7. Good. |
| Query performance | Not measured: no load tests, no `pg_stat_statements` review. Every storefront page calls `storefront-config` and `customers/me` with `no-store`. |
| Backups | Neon free history window: 6 hours, 1 GB of change history. No logical dumps. Never restored. |
| Storage growth | Free plan storage caps apply (Unverified). The search read model and generated-image metadata grow with the catalog. |

Answers to the required questions:

- **What if the database becomes unavailable?**
  - All APIs fail and the storefront shows its error page.
  - `/health` still says `OK`, so Render doesn't restart anything and **no alert fires**.
- **What if the database is corrupted?**
  - Restore within 6 hours by hand with Neon PITR, untested.
  - After that window, the data can't be recovered.
- **What if a deploy introduces a bad migration?**
  - The build has already migrated the database.
  - Recovery means a manual Neon PITR, losing every write made since the restore point, plus a manual redeploy of the old commit.
- **Are backups available and restorable?** Only Neon's built-in history. It is unverified that the hosted project is on the free plan,
  and nothing has ever been restored.
- **Worst-case data loss:** everything, if the Neon project is lost or deleted. Otherwise, anything older than 6 hours that is
  corrupted unnoticed.

**Recommended configuration:**

- Neon Launch, Postgres 17, ap-southeast-1.
- PITR history window of **7 days** (Launch) or 14–30 days (Scale).
- Direct endpoint for migrations and the worker; evaluate the pooled endpoint for the web tier only after the load test.
- Separate roles:
  - `app_rw`: runtime;
  - `app_migrate`: pre-deploy;
  - `readonly`: support.
- IP allow list if the plan supports it.
- A pre-release branch before each migration.
- A nightly `pg_dump` off-site.
- Monthly restore tests.

Details: [disaster-recovery.md](disaster-recovery.md).

### 6.3 Redis and background processing

**Current hosted usage of Redis:** none, for every purpose:

- cache
- sessions
- rate limiting
- event processing
- background jobs
- locks
- queues

The deployed config at `0ca4c1f` has no Redis wiring. Local `HEAD` adds `event-bus-redis`, `workflow-engine-redis`, `locking-redis`,
`caching-redis`, Redis admin sessions (`projectConfig.redisUrl`) and a Redis rate-limit store, all switched on by `REDIS_URL`.

| Question | Answer |
|---|---|
| Can jobs be retried safely? | **Vendor routing:** yes, by design. A stable idempotency key, lookup before resubmit, and unknown outcomes go to `needs_review` instead of being retried automatically. **Search reindex:** idempotent, rebuilt every 15 min. **In-memory event bus (hosted):** events are lost on restart and not retried. |
| Can jobs fail without losing data? | Order data is written in workflows backed by Postgres. Event-driven side effects (search refresh) are lost in memory but repaired by the full rebuild job at `HEAD`. PayPal captures have **no** webhook backstop. |
| Can jobs be monitored? | No: there is no job dashboard, metrics or alerts. The logger prints the reindex result. |
| Duplicate processing? | Vendor submissions are protected by unique constraints. The scheduled job is idempotent. With several `shared`-mode instances and no Redis, each instance would run the cron job. Redis plus the worker mode fixes this. |
| Redis dependencies that can take everything down (target state) | Event bus, workflow engine and locking are hard dependencies once configured: if Redis is down, checkout workflows fail. The rate limiter fails open by design (`rate-limit/middleware.ts`), which is a reasonable availability choice but means no limits during an outage. |

**Recommendation:**

- Render Key Value on the **private network only**, Starter (256 MB) for Tier 2.
- Persistence: AOF or snapshotting as the plan offers. Redis holds workflow state and sessions, which are recoverable, but losing them
  mid-checkout is customer-visible.
- `maxmemory-policy noeviction` for workflow and lock keys. If the cache needs eviction, use a separate instance or database for it.
- Alert on connection errors.
- Split the web tier (`server`) from the background worker (`worker`).

### 6.4 Security

The critical and high items are summarised in §7, and the full list is in the risk register (§16). The table covers each area audited.

| Area | Finding | Severity |
|---|---|---|
| Deployed code | Pre-hardening release live: no rate limits; PayPal trusts the client report when no secret is set; buyer views expose commission and payout fields; non-`Secure` cookies | **Critical** |
| Credentials | Demo buyer and vendor passwords published (README at `0ca4c1f`) and listed on the hosted `/login` | **Critical** |
| Admin | Public `/app`. The deployed version has no rate limit or lockout on `/auth/user/emailpass`. The admin email pattern is documented (`DEPLOY-RENDER.md`). No MFA. The password is strong per the docs (Unverified). | **High** |
| Secret management | Secrets live in the provider dashboards. Render generates `JWT_SECRET` and `COOKIE_SECRET`. `.env` and `.env.local` are git-ignored. **No secrets in Git history** (scanned for DB URLs, JWT/cookie secrets, PayPal secrets, AWS keys and private keys; only test fixtures and placeholders matched). | Good |
| Local secret files | `backend/.env` holds 11-character dev JWT and cookie secrets (local only). Root `.env.local` and `.vercel/.env.production.local` hold a `VERCEL_OIDC_TOKEN` (short-lived, git-ignored). Values were not reproduced in this report. | Low |
| Tracked env files | `backend/.env.test` (local throwaway test DB credentials), `backend/.env.template` and `storefront/.env.example` contain local defaults only | Low |
| Shared credentials | The PayPal sandbox app is shared with another project (per comments in the local env files) | Low (sandbox) |
| CORS | Driven by env vars with no wildcard in code. Actual values are Unverified. | — |
| Security headers | Backend: no HSTS, CSP, X-Frame-Options or nosniff; `x-powered-by: Express`. Storefront: HSTS present, no CSP or X-Frame-Options, `X-Powered-By: Next.js`. | Medium |
| HTTPS/TLS | Both platforms terminate TLS; the database uses verified TLS | Good |
| Sessions and cookies | httpOnly, `SameSite=Lax`, `Secure` only at `HEAD`. JWT is stateless, so logout only deletes the cookie (no revocation). Medusa's default token lifetime applies (not configured; verify). | Medium (deployed) / Low (`HEAD`) |
| Rate limiting (`HEAD`) | Good design: per IP, per IP plus identifier, lockout, fail-open. Two problems: (1) auth calls come from **Vercel functions**, so `req.ip` is a Vercel egress IP and every shopper shares the per-IP buckets (Inferred from the server-action architecture plus Medusa's `trust proxy = 1`); (2) the per-email lockout lets anyone lock a known account for 15 min. `docs/DEPLOYMENT_PLAN.md` mentions `TRUST_PROXY=true`, but no code reads that variable. | Medium |
| Access control and vendor isolation | Ownership checks return 404 for another actor's resources. Vendor routes are under `/vendors/me*` with the vendor actor type. Covered by `security.spec.ts` (17 cases), which runs locally only. | Good (code), unverified in production |
| Database access | Public Neon endpoint, password plus TLS. No IP allow list (Unverified). Single owner role. | Medium |
| Redis access | Not applicable today. Target: private network only. | — |
| Dependencies | Backend production dependencies: **88 advisories (1 critical, 22 high, 65 moderate)**, almost all transitive through Medusa 2.22.1: lodash, zod, react-router (admin UI), graphql-tools; the critical cross-spawn issue affects Windows batch files only. Medusa 2.23.x exists. Storefront: 1 moderate (Next.js `use cache` / `unstable_cache` information disclosure). | Medium |
| Docker | Local only: ports bound to `127.0.0.1`, throwaway password, images pinned by tag (not digest). No production containers. | Low |
| CI/CD and GitHub | No CI. No branch protection (the plan doesn't support it on private repos). Any push to `main` deploys to production. Secret scanning and push protection for private repos are not enabled on the current plan. | High |
| Webhooks | None implemented, so no signature handling exists | High once real payments exist |
| File uploads | Vendors can't upload files today: CSV rows are parsed and images are generated server-side as escaped SVG with no script or `href`. A future upload feature must use object storage with type and size checks. | Low (today) |
| Payment security | Sandbox only, enforced in code (`validateOptions` rejects non-sandbox `apiBase`). PCI scope is minimal, since card data never touches NexaMart. Browser-side capture before order creation; no webhooks. | High (blocker for real payments) |
| Sensitive logging | No structured logging policy and no PII scrubbing. Medusa logs request errors to stdout. | Medium |

### 6.5 CI/CD and deployment

See [deployment-strategy.md](deployment-strategy.md) for all answers. In summary:

- Pushes deploy automatically to production on both platforms.
- No tests run first.
- Migrations run inside the Render build.
- Previews share the production backend.
- No approvals.
- Rollback covers code only.
- Backend and storefront can briefly run incompatible versions.

The target 15-stage pipeline is designed in that document.

### 6.6 Environment management

| Concern | Today | Problem |
|---|---|---|
| Separation | Local and production only. CI test databases are created by the Medusa test runner locally. | No staging |
| Variables | Templates are committed and real files git-ignored. Good. | No inventory of which environment has which variable |
| Database | Local (Compose or native) and Neon. **Hosted seeding is done from the developer's machine** by exporting the production `DATABASE_URL` into the shell (`DEPLOY-RENDER.md` §3). | One typo away from running local scripts against production |
| Redis | Local only | — |
| Payments | Sandbox everywhere, enforced in code | Good for now; needs an env guard when live keys arrive |
| Test vs real data | The hosted database contains demo data, demo accounts and (`HEAD`) the seed's random passwords | It can never become the production database |
| Vercel scopes | Both env vars target **production and preview** | Preview deployments use the production backend and data |
| Demo mode | `DEMO_MODE` gates the demo-login listing at `HEAD`, but the deployed version lists them unconditionally | Fixed by releasing `HEAD` |

The proposed four-environment strategy and its guard rails are in
[target-production-architecture.md §8](target-production-architecture.md#8-environment-architecture).

### 6.7 Monitoring and observability

| Capability | Exists? |
|---|---|
| Application logs | Render and Vercel log viewers (retention depends on the plan) |
| Infrastructure logs and metrics | Render and Vercel built-in metrics (dashboards not verified) |
| Error tracking | **No** |
| Performance and APM | **No** (`instrumentation.ts` is commented out) |
| Uptime | **No** external monitor. Render's health check is internal and static. |
| API, DB, Redis and job monitoring | **No** |
| Deployment monitoring | Platform deploy notifications only (Unverified) |
| Alerting | **No** |

How each failure would be detected today:

| Failure | Detected today? |
|---|---|
| Backend down | Only when a user notices. Render restarts a crashed process, but nobody is told. |
| Storefront down | Only when a user notices |
| DB connection failure | No: `/health` stays green |
| Redis failure | Not applicable today; no detector planned in code |
| Payment failure | No |
| Checkout errors | No, unless someone reads the logs |
| High latency, memory, CPU | Only by viewing the Render metrics by hand |
| Failed jobs | No |
| Abnormal traffic or security incidents | No |

**Minimum monitoring for launch:**

- Sentry on both apps.
- Uptime checks on the storefront and backend `/ready`.
- Alerts on 5xx rate, checkout failures, webhook failures, worker heartbeat and DB connection saturation.
- Use Render and Vercel built-in metrics. **Prometheus and Grafana are unnecessary** at this scale.

Details: [target-production-architecture.md §10](target-production-architecture.md#10-monitoring-and-observability-architecture).

### 6.8 Scalability and performance

Strengths:

- Server-side rendering co-located with the backend.
- Postgres full-text search with GIN and `pg_trgm` indexes instead of `LIKE` scans.
- Medusa's server/worker split and Redis modules are already wired in code.
- Prices are computed server-side.

Bottlenecks, in the order they are expected to bite. These are estimates **that must be benchmarked on staging, never against the live
services**:

| Load | What likely breaks first | Why (assumptions) |
|---|---|---|
| **100 concurrent users** | The free 512 MB backend: memory pressure or OOM restarts, plus a 1-minute cold start after idle. Neon free compute (0.25 CU base) may add latency. | Idle use is about 400–440 MB (Docs). Each page view makes 2–4 uncached backend calls (`storefront-config` with `no-store`, `customers/me`, page data). |
| **1,000 concurrent users** | One Node event loop on one instance; checkout latency, because vendor routing runs synchronously inside the checkout request; the default DB pool and Neon connection limits; in-memory locks that stop coordinating once there is more than one instance | Every page render calls the backend. No HTML caching, because pages read cookies. |
| **10,000 concurrent users** | Needs several web instances (requires Redis), CDN-cached catalog pages or data, a separate search engine or read replica, asynchronous vendor routing in the worker, and image delivery from a CDN | Postgres FTS on the primary and per-request config fetches don't scale this far without caching |

**Phased approach:** don't introduce Kubernetes or microservices.

1. Paid instance, Redis and worker.
2. Measure with k6 on staging.
3. Cache `storefront-config` and public catalog data in the storefront.
4. Add a second web instance.
5. Add a read replica or dedicated search only when the measurements show the need.

### 6.9 Disaster recovery and business continuity

See [disaster-recovery.md](disaster-recovery.md). Today:

- No RPO or RTO is defined or achievable.
- PITR (6 h, free) is the only safety net.
- No runbooks, restore tests or incident process exist.

### 6.10 Storage and media

| Version | Where images live | Assessment |
|---|---|---|
| Deployed (`0ca4c1f`) | No file module. Products show initials tiles or external thumbnail URLs. | Nothing to lose, but no media capability either |
| `HEAD` | `@medusajs/file-local` writes generated SVGs into `backend/static` (2,203 files and 9.7 MB locally, git-ignored), served by the backend at `/static` | **Unsuitable for Render.** (1) The instance filesystem is ephemeral: every deploy or restart deletes the files, while the `generated_image` table keeps the URLs and never regenerates them. (2) The URL base is `MEDUSA_BACKEND_URL`, which is deliberately **unset** on Render, so the stored URLs would be `http://localhost:<PORT>/static/...`. (3) Files are served from the Node process instead of a CDN. (4) Files can't be shared across instances. |

**Recommendation:**

- An S3-compatible bucket: Cloudflare R2, AWS S3 or similar, through Medusa's S3 file provider.
- Public product images behind the bucket's CDN or a custom domain.
- A private prefix for future vendor documents, served through signed URLs.
- Versioning with 30-day non-current retention.
- Cloudinary only if image transformations become a need; the generated SVGs don't need it.
- Do this before releasing the image feature to any hosted environment.

### 6.11 Network and infrastructure

| Service | Should be public? | Today |
|---|---|---|
| Storefront | Yes | Public |
| Backend store, auth and vendor APIs | Yes (Vercel isn't on Render's private network) | Public |
| Admin `/app` and `/admin/*` | Ideally restricted | Public, with no rate limit on the deployed version |
| Postgres | No (TLS plus allow list as compensation, since Neon is reached over the internet) | Public endpoint, TLS |
| Redis (target) | **Never** | Not applicable |
| Worker (target) | Never (no HTTP) | Not applicable |

The recommended topology is in [target-production-architecture.md §5](target-production-architecture.md#5-network-architecture).

### 6.12 Cost

See §14.

## 7. Critical security findings

| ID | Finding | Location | Severity | Remediation |
|---|---|---|---|---|
| S-01 | Hosted environment runs pre-hardening code (13 commits behind) | GitHub `main` = `0ca4c1f`; Vercel deployment SHA; live `storefront-config` | **Critical** | Release the hardened baseline through a PR (roadmap A1–A2) |
| S-02 | Demo account credentials publicly known and listed on the hosted login page | README and `DEPLOY-RENDER.md` at `0ca4c1f`; live `/login` | **Critical** | Reseed with random passwords or delete the demo accounts; never reuse this database for production (A3) |
| S-03 | No rate limiting or lockout on the deployed backend, including admin sign-in, with a known admin email pattern | `0ca4c1f` `middlewares.ts` has no limiter | **High** | Release `HEAD`'s limiter; confirm a strong admin password (A4) |
| S-04 | PayPal payment accepted on the browser's report when `PAYPAL_CLIENT_SECRET` is unset (deployed version) | `0ca4c1f` `modules/paypal/service.ts` `loadCapture` | **High** (sandbox only, but it creates fake "paid" orders) | Release `HEAD` (verification mandatory) and set the secret, or disable PayPal |
| S-05 | No CI, no branch protection: any push deploys to production | No `.github/`; GitHub API 403 | **High** | Roadmap B1 |
| S-06 | Previews would use the production backend | Vercel env targets | **Medium** | Scope env vars per environment (B2) |
| S-07 | Missing CSP and frame protection on both apps; no backend security headers | Live headers | **Medium** | A6 |
| S-08 | Rate-limit IP keys resolve to Vercel egress IPs; per-email hard lockout enables targeted lockout | `rate-limit/middleware.ts:38`, architecture | **Medium** | A5 |
| S-09 | 88 backend dependency advisories (1 critical, 22 high), mostly transitive | `npm audit --omit=dev` | **Medium** | A7 plus CI audit gate |

No secret values were found in tracked files or Git history. Local git-ignored files hold development secrets and a short-lived Vercel
OIDC token; their values are deliberately not reproduced here.

## 8. Reliability and availability assessment

| Aspect | Assessment |
|---|---|
| Uptime | No SLA, no measurement. Free-tier sleep means the first request after idle waits about 1 minute. |
| Redundancy | None in any tier |
| State durability | In-memory event bus, workflow engine, locks, cache and admin sessions are lost on every sleep, restart or deploy |
| Failure detection | A static health check, no external monitoring |
| Graceful degradation | The storefront has error boundaries (`error.tsx`, `not-found.tsx`); the rate limiter fails open. Good. |
| Payment consistency | A browser capture followed by failed order creation leaves a captured payment without an order, with no webhook or reconciliation to detect it |
| Background work | Runs in the web process (`shared` mode) |

## 9. Database and Redis assessment

See §6.2 and §6.3. Summary:

- **Postgres:** the correct engine, a managed provider, verified TLS, sound constraints and indexes. Free tier, backups only for 6 hours,
  migrations coupled to the build, one all-powerful role.
- **Redis:** well-prepared in code, absent in hosting. Required before more than one instance or any real traffic.

## 10. CI/CD assessment

Nothing gates deployment. Tests exist and are valuable (unit, about 53 HTTP integration cases covering security and checkout, and 6
Playwright cases), but they run only when the developer runs them. See [deployment-strategy.md](deployment-strategy.md).

## 11. Monitoring assessment

Effectively absent beyond provider dashboards. See §6.7.

## 12. Scalability assessment

See §6.8. The code is closer to scalable than the infrastructure: worker mode and Redis modules exist. The first real limit is the
free instance, then synchronous checkout routing and uncached per-request backend calls.

## 13. Disaster recovery assessment

See [disaster-recovery.md](disaster-recovery.md).

| | |
|---|---|
| **We have** | Neon's built-in history window (probably 6 h); the code in Git, except the unpushed and uncommitted work |
| **We lack** | Off-site backups; pre-migration recovery points; restore procedures; restore tests; RPO/RTO; runbooks; incident process; a secrets inventory and rotation procedure; media durability |

## 14. Infrastructure cost estimates

Prices were taken from provider pages and search results on 2 Dec 2026:

- **Neon** (plans page): Free has a 6-hour history window; Launch up to 7 days; Scale up to 30 days; usage-based compute about
  $0.106 per CU-hour on Launch; history storage $0.20 per GB-month.
- **Render:** Starter $7 (0.5 CPU / 512 MB); Standard $25 (1 CPU / 2 GB); Key Value from $10 (256 MB). These figures come partly from
  third-party summaries.
- **Vercel** (docs): Pro $20 per month platform fee with usage credit; Hobby is non-commercial.

**Every total below is an estimate. Confirm prices in each provider's dashboard before purchasing.** Usage-based items (Neon compute,
Vercel overage, bandwidth) depend on traffic.

### Tier 1: portfolio and demo

- **Architecture:** today's topology (Vercel Hobby, Render free, Neon free), after Phase A.
- **Services:**
  - Required: none beyond today's.
  - Optional: Render Starter ($7) to remove the 15-minute sleep. Memory stays at 512 MB.
  - Optional: a free uptime monitor.
- **Estimated monthly cost:** **$0–7**
- **Limitations:**
  - Cold starts.
  - 512 MB of memory.
  - In-memory state.
  - 6-hour PITR.
  - Non-commercial licence on Vercel Hobby.
  - No email.
  - Synthetic data only.
- **Upgrade when:** any real user, real data, or commercial intent.

### Tier 2: small production launch

- **Architecture:** the target architecture in §4.
- **Services:**

  | Service | Est. $/month |
  |---|---|
  | Render web, Standard 2 GB | 25 |
  | Render worker, Starter (Standard if memory requires it) | 7–25 |
  | Render Key Value Starter | 10 |
  | Render workspace plan (Hobby, or Pro for team features) | 0–25 |
  | Neon Launch: production plus a staging branch, 7-day PITR | 15–30 |
  | Vercel Pro (1 seat) | 20 |
  | Staging backend (Render Starter) plus Key Value (free) | 7 |
  | Object storage plus CDN (R2 or S3, a few GB) | 0–5 |
  | Backup bucket (separate account) | 1–5 |
  | Sentry (Developer or Team) | 0–26 |
  | Uptime monitor (free tier) | 0 |
  | Email provider (free or entry tier) | 0–20 |
  | GitHub Pro (branch protection on a private repo) | 4 |
  | **Estimated total** | **≈ $90–200** |

- **Limitations:**
  - Single region.
  - One web instance, so a restart means brief downtime.
  - Provider outages are accepted.
  - Manual scaling.
- **Upgrade when:**
  - Sustained CPU above 60% or p95 above target on the measured load.
  - More than one web instance needed for availability.
  - Revenue makes 30-minute outages unacceptable.

### Tier 3: growth and scale

- **Architecture:**
  - 2–4 web instances (Standard or Pro) with autoscaling.
  - 1–2 workers.
  - Key Value at 1 GB or more.
  - Neon Scale with 30-day PITR and a read replica.
  - Vercel Pro plus usage.
  - Optionally Meilisearch or Algolia.
  - A log management tool.
  - Sentry Team.
  - OpenTelemetry tracing.
  - Possibly Cloudflare in front for WAF and caching.
- **Estimated monthly cost:** **≈ $350–900+**, mostly usage-driven: database compute, bandwidth, function invocations.
- **Limitations:** still single-region on the backend. Multi-region needs a deliberate data-replication design.
- **Upgrade beyond when:** multi-region latency or regulatory requirements, or several teams. Even then, consider managed container
  platforms before Kubernetes.

## 15. Production readiness scorecard

Scores apply to the **hosted system as it runs today**. The code at `HEAD` would score higher in Security, Redis and Scalability once
deployed on suitable infrastructure. That potential is noted, not counted.

| Category | Score | Evidence | Gaps |
|---|---:|---|---|
| Infrastructure | 1 | Free Render (512 MB, sleeps) and Vercel Hobby; co-located regions | Paid sizing, worker, redundancy, commercial licence |
| Security | 1 | Hosted code lacks the Phase 0 fixes; public demo credentials; no headers. TLS everywhere and no secrets in Git. | Release the hardened code, rotate credentials, headers/CSP, CI scanning |
| Database | 2 | Managed Neon, verified TLS, constraints and indexes, additive migrations | Free tier, 6 h PITR, migrations in the build, single role |
| Redis | 1 | Fully wired in code at `HEAD`, absent in hosting | Provision Key Value, private network |
| CI/CD | 1 | Git auto-deploy on both platforms | No CI, no protection, no staging, no approval |
| Environment management | 1 | Templates, git-ignored env files, sandbox-only payment guard | No staging; previews use production; manual seeding with the production URL |
| Monitoring | 1 | Provider dashboards only | Error tracking, uptime, alerts, readiness |
| Logging | 1 | stdout logs in the provider viewers | Structure, request IDs, retention, PII policy |
| Backup and recovery | 1 | Neon's built-in history window (probably 6 h) | Paid PITR, off-site dumps, restore tests |
| Scalability | 1 | Single instance, in-memory state | Redis, worker, multiple instances |
| Performance | 2 | Co-located regions; FTS with GIN; server-side pricing | Uncached per-request config calls, cold starts, synchronous routing, no baseline |
| Network security | 1 | TLS everywhere; local services bound to `127.0.0.1` | Public admin without limits, no allow lists, no WAF config verified |
| Storage | 1 | No durable media; `HEAD` design writes to ephemeral disk with wrong URLs | Object storage plus CDN |
| Disaster recovery | 0 | Nothing implemented; targets exist only in a planning doc | Everything in disaster-recovery.md |
| Cost optimisation | 3 | Appropriately $0 for a demo; no waste | Not yet a question for production; budget plan in §14 |
| **Overall** | **1.2 / 5** (18 / 75) | | |

The overall score is an **assessment indicator only**. It is not a certification, and it doesn't prove production readiness or
unreadiness on its own.

## 16. Risk register

Scales: Severity Critical/High/Medium/Low; Probability High/Medium/Low (if nothing changes); Impact High/Medium/Low.

| ID | Area | Risk | Current evidence | Sev. | Prob. | Impact | Recommended mitigation |
|----|------|------|------|------|------|------|------|
| R-01 | Release | Hosted code differs from the reviewed code, so security fixes are not live | `origin/main` = `0ca4c1f`; Vercel SHA; live config | Critical | High | High | Release through a PR; deployed SHA check in CI (A1, B1) |
| R-02 | Security | Account takeover of demo accounts; data written by strangers | Public passwords; `/login` lists accounts | Critical | High | Medium (demo data) / High (if real data) | Rotate or delete; fresh production database (A3, B6) |
| R-03 | Security | Admin brute force with no rate limit | `0ca4c1f` middlewares; documented admin email | High | Medium | High | Release the limiter; strong password; restrict admin (A4, change 14) |
| R-04 | Payments | Orders marked paid without verified payment | `0ca4c1f` PayPal `loadCapture` | High | Medium | Medium (sandbox) | Release `HEAD`; set the secret or disable PayPal |
| R-05 | Payments | Captured payment without an order (browser capture, no webhooks) | `paypal/service.ts:205`; README §8 | High | Low–Medium | High once real payments exist | Server-side orders, webhooks, reconciliation (change 11) |
| R-06 | Data | Unrecoverable loss: only a 6 h history, no off-site copy | No backup tooling | High | Low | High | Paid PITR, nightly dump, restore tests (change 9) |
| R-07 | Deploy | A bad migration runs during the build and leaves the schema changed | `render.yaml` build command | High | Medium | High | Pre-deploy migrate, pre-release branch, expand/contract |
| R-08 | Deploy | Untested code reaches production on push | No CI, no protection | High | High | Medium–High | CI gates, protection, staging |
| R-09 | Runtime | State lost on restart: in-flight workflows, events, admin sessions | No Redis | High | High (free tier sleeps) | Medium | Key Value plus Redis modules (change 5) |
| R-10 | Runtime | OOM or crash on 512 MB; 1-minute cold starts | `DEPLOY-RENDER.md` measurements | High | High | Medium | Standard 2 GB, worker split |
| R-11 | Media | Images lost on deploy; `localhost` URLs persisted | `HEAD` `medusa-config.ts`; `MEDUSA_BACKEND_URL` unset on Render | High | High if `HEAD` is deployed unchanged | Medium | Object storage first (change 6) or set the URL and accept regeneration |
| R-12 | Observability | Outages and checkout failures go unnoticed | No Sentry, uptime or alerts; static `/health` | High | High | High | Changes 7 and 8 |
| R-13 | Environments | Preview or local scripts write to production data | Vercel preview scope; seeding with the production URL from a shell | Medium | Medium | High | Staging, env scoping, start-up guards |
| R-14 | Security | Shared per-IP buckets (Vercel egress) throttle legitimate users; targeted account lockout | `rate-limit/middleware.ts`; server-action architecture | Medium | Medium | Medium | Trusted client-IP forwarding; progressive lockout |
| R-15 | Security | XSS or clickjacking impact not contained | No CSP or X-Frame-Options | Medium | Low | Medium | Headers and CSP (change 3) |
| R-16 | Supply chain | Exploitable transitive vulnerability | 88 backend advisories | Medium | Low–Medium | Medium–High | Upgrade Medusa; CI audit gate; Dependabot |
| R-17 | Functional | No password reset or order emails | No notification module | Medium | High | Medium | Change 10 |
| R-18 | Licence | Commercial use on Vercel Hobby | Vercel plan | Medium | High at launch | Low–Medium | Vercel Pro |
| R-19 | Code loss | Unpushed commits and an uncommitted working tree exist only on one laptop | `git status`, 13 commits ahead | High | Medium | High | Commit and push to a branch (not `main`) promptly |
| R-20 | Database | Connection exhaustion when scaling out | No pool config; direct endpoint | Medium | Low now | Medium | Pool sizing plus load test before a second instance |
| R-21 | Security | Stolen JWT valid until expiry; no revocation | Stateless JWT; logout deletes the cookie | Low | Low | Medium | Short token lifetime; rotate `JWT_SECRET` on incident |
| R-22 | Network | Public database endpoint | Neon public host | Medium | Low | High | IP allow list where available; least-privilege roles |
| R-23 | Docs drift | Runbooks and plans describe behaviour the code lacks (`TRUST_PROXY`; README "Redis isn't configured" vs `HEAD`) | `DEPLOYMENT_PLAN.md` §3, §7; README §8 | Low | Medium | Low | Fix during the related changes |
| R-24 | Provider | A Render or Neon regional outage means a full outage | Single region | Medium | Low | High | Accept at Tier 2; documented; dump-based restore elsewhere |
| R-25 | Compliance (non-infra) | Seller-of-record, GST, payment terms and data protection not established | README §8 | High | — | High | Legal review before real payments (outside this audit) |

### Prioritisation

| Bucket | Risks |
|---|---|
| **Immediate blockers** (even for continued public demo use) | R-01, R-02, R-03, R-04, R-19 |
| **Must fix before production** | R-05, R-06, R-07, R-08, R-09, R-10, R-11, R-12, R-13, R-17, R-18, R-25 |
| **Recommended before launch** | R-14, R-15, R-16, R-22 |
| **Future improvements** | R-20, R-21, R-23, R-24 |

## 17. Recommended implementation roadmap

Phases A–F, each with tasks, priority, dependencies, effort, cost, outcome, acceptance criteria and risks, are in
[production-roadmap.md](production-roadmap.md). Effort summary:

| Phase | Effort |
|---|---|
| A: critical security | 3–6 days |
| B: foundation | 2–3 weeks |
| C: observability | 3–5 days |
| E: disaster recovery | 3–4 days |
| D: performance | as measured |
| F: growth | only when triggered |

## 18. Proposed OpenSpec changes

Fifteen independent changes with objectives, scope, dependencies, risk, priority, acceptance criteria and order are in
[production-roadmap.md §2](production-roadmap.md#2-proposed-openspec-changes-not-created). In order:

1. `release-hardened-baseline-to-hosted`
2. `add-ci-quality-gates`
3. `harden-edge-and-rate-limit-identity`
4. `add-staging-and-environment-separation`
5. `run-backend-on-durable-runtime`
6. `move-media-to-object-storage`
7. `add-readiness-and-health-checks`
8. `add-production-observability`
9. `establish-database-backup-and-recovery`
10. `add-transactional-email`
11. `move-payments-server-side-with-webhooks`
12. `write-disaster-recovery-runbooks`
13. `establish-performance-baseline`
14. `restrict-admin-access`
15. `scale-backend-horizontally`

Change 2 is carved out of the existing `establish-test-and-release-pipeline`. Change 11 aligns with roadmap decision D10 (Razorpay).
None of these changes has been created.

## 19. What is already good and should not be changed

- **The provider choice and region alignment:** Vercel `sin1`, Render Singapore and Neon ap-southeast-1.
- **Server-side BFF pattern.** The browser never calls the backend, tokens live in httpOnly cookies, and only one `NEXT_PUBLIC_*`
  variable exists.
- **Verified database TLS:** `rejectUnauthorized: true`, enabled from `sslmode`.
- **`render.yaml` as code:**
  - `generateValue` for the JWT and cookie secrets;
  - `sync: false` for the other secrets;
  - `rootDir`-scoped builds;
  - telemetry disabled.
- **Redis-ready, worker-ready config switches:** `REDIS_URL`, `MEDUSA_WORKER_MODE`, `DISABLE_MEDUSA_ADMIN`. They turn on the target
  architecture without code changes.
- **Rate-limit design:** layered windows, lockout counted before the handler, fail-open with throttled logging. Only the IP identity
  needs fixing.
- **Payment safety rails:** sandbox enforced in code, verification against the PayPal API at `HEAD`, payment-method rules enforced
  server-side.
- **Idempotent vendor routing:** unique keys, lookup before resubmit, `needs_review` instead of blind retries.
- **Additive-migration discipline and committed migration snapshots.**
- **Local Compose bound to `127.0.0.1`**, with health checks and pinned image tags.
- **No secrets in Git history**, and templates instead of real env files.
- **A real test suite**, including a security suite: it only needs to run in CI.
- **OpenSpec discipline and honest docs.** README §8 and `DEPLOYMENT_PLAN.md` already describe much of the target state.

## 20. What should be fixed immediately

1. Commit the working tree, and push both it and the 13 local commits **to a branch**. This protects against losing the code (R-19)
   and doesn't trigger a deploy.
2. Confirm or rotate the hosted admin password (R-03).
3. Decide whether the hosted demo should stay public.
   - **If yes:** release the hardened baseline through a PR with the Render env vars prepared, then reseed or rotate the demo accounts
     (R-01, R-02, R-04).
   - **If no:** suspend the Render service and enable Vercel deployment protection on the production URL until then.

   This is a decision for the owner, and nothing was changed during the audit.
4. Don't release the `HEAD` file-module behaviour to Render until object storage exists (R-11).

## 21. What is unnecessary at the current scale

- Kubernetes, service mesh, microservices, multi-cloud or multi-region backends.
- Self-hosted Prometheus, Grafana or ELK. Use the platform metrics plus Sentry.
- Database read replicas, sharding or a dedicated search cluster, until load tests show the need.
- Terraform for everything. `render.yaml` plus a documented settings runbook is enough until the team grows.
- A separate API gateway. Medusa plus the Vercel firewall cover the current needs.
- Cloudinary, unless image transformation becomes a product need.

## 22. Final verdict

**Is NexaMart production-ready?**
No. The codebase is well ahead of the infrastructure, but the hosted system runs unhardened code on free-tier, stateful, unmonitored
and practically unrecoverable infrastructure.

**The five biggest blockers:**

1. The hosted environment runs stale, unhardened code with publicly known working demo credentials, and no release process guarantees
   that the deployed code is the reviewed code.
2. There is no production payment path. PayPal is sandbox-only, captured in the browser, with no webhooks or reconciliation. The planned
   Razorpay integration doesn't exist yet.
3. The runtime is stateful and fragile: one free 512 MB instance that sleeps; event bus, workflows, locks and sessions in memory; no
   worker; media designed for ephemeral disk.
4. Recovery is barely possible: a 6-hour history window, no off-site backup, migrations inside the build with no recovery point, and
   nothing ever restored.
5. There is no delivery or detection safety net: no CI, branch protection, staging, error tracking, uptime monitoring, alerts or
   readiness check.

**Can Render + Vercel serve a small production launch?**
Yes. On paid plans and in the Tier 2 shape:

- Render Standard web plus a worker plus Key Value on the private network, with pre-deploy migrations.
- Vercel Pro.
- Neon Launch with 7-day PITR.
- Object storage, Sentry and an uptime monitor.

No provider migration is needed.

**Mandatory before accepting real customers and payments:**

- The hardened code released through CI with branch protection and staging.
- A fresh production database: no demo accounts, 7-day PITR or longer, a nightly off-site dump, a tested restore, and pre-migration
  branches.
- Redis-backed Medusa modules on a paid instance, plus a worker.
- Object storage for media.
- Readiness checks, Sentry, uptime monitoring and alerts.
- Security headers and CSP.
- Transactional email (password reset).
- Server-side payment creation and capture with signed webhooks and reconciliation.
- Vercel Pro.
- Separately, the legal and commercial prerequisites in README §8.

**What can be deferred:**

- Multiple web instances and autoscaling.
- OpenTelemetry tracing.
- Read replicas and dedicated search.
- Admin access proxy (strongly recommended soon after launch).
- Terraform.
- Multi-region.
- Load testing beyond a launch baseline.

**The most cost-effective production architecture:**
Tier 2 in §14, at **about $90–200 per month**:

- Vercel Pro (storefront and vendor portal).
- Render Standard web and a Starter or Standard worker, with Key Value on the private network.
- Neon Launch with branching and PITR.
- A Cloudflare R2 (or S3) bucket with CDN.
- Sentry free or Team, a free uptime monitor, and an entry-tier email provider.
- GitHub Pro (or a public repository) with Actions CI.

Add a second web instance only after a staging load test justifies it.

**The very first OpenSpec infrastructure change:**
`release-hardened-baseline-to-hosted`. It is zero-cost and low-complexity, it removes both critical findings, and it establishes the
"deployed SHA = reviewed `main`" discipline every later change depends on. Run `add-ci-quality-gates` immediately after it, ideally in
parallel.
