# Production infrastructure roadmap

Part of the [production readiness audit](production-readiness-audit.md). This document is a plan only: no OpenSpec change listed here has
been created. Each change listed in §2 goes through `/opsx:propose` when it is approved. Several of them touch auth, payments, data
models or deployment, all of which CLAUDE.md says need a proposal.

Effort estimates assume one developer who knows the codebase. Costs are estimates; see the cost tiers in the audit (§14).

## 1. Phases

### Phase A: critical security and reliability (before anyone except the developer uses the hosted environment)

| Task | Priority | Depends on | Effort | Cost |
|---|---|---|---|---|
| A1. Commit the working tree in reviewed commits. Open a PR, review it, and merge it **only when a redeploy is intended**. | P0 | — | 0.5–1 d | $0 |
| A2. Before that redeploy, set the Render env vars: `MEDUSA_BACKEND_URL` (file URLs), CORS, `PAYPAL_CLIENT_SECRET` (or leave PayPal disabled), and confirm `DEMO_MODE` is unset on Vercel | P0 | A1 | 1 h | $0 |
| A3. Rotate the hosted demo accounts: reseed the hosted database with random passwords (the `HEAD` seed policy), or delete the demo buyer and vendor accounts. Treat the hosted database as **demo-only forever**. | P0 | A1 | 0.5 d | $0 |
| A4. Confirm the admin user on the hosted database has a strong, unique password. Rotate it if unsure. | P0 | — | 15 min | $0 |
| A5. Fix rate-limit client identity behind Vercel: forward the real client IP from server actions (signed header), or key on identifier only for storefront-originated calls. Make the per-identifier lockout progressive, not hard, to avoid targeted lockout. | P1 | A1 | 1–2 d | $0 |
| A6. Security headers: CSP (report-only first), `frame-ancestors`/X-Frame-Options, X-Content-Type-Options and Referrer-Policy on the storefront; HSTS, nosniff and no `x-powered-by` on the backend | P1 | — | 1 d | $0 |
| A7. Triage `npm audit`. Upgrade Medusa 2.22.1 to the latest 2.x patch in a separate change with the full test suite. Next.js has 1 moderate advisory. | P1 | CI (B) preferred | 1–2 d | $0 |
| A8. Don't move media to Render's disk. Keep the generated-image feature local until Phase B4 (object storage) lands, or confirm URLs and persistence first. | P0 if A1 ships `HEAD` | A1 | 0.5 d | $0 |

- **Outcome:** the hosted environment runs the reviewed, hardened code, with no publicly known working credentials.
- **Acceptance criteria:**
  - The Vercel and Render deployed SHAs equal `main`.
  - The live `storefront-config` includes `payments`.
  - The hosted `/login` lists no demo logins.
  - The README demo passwords fail against the hosted backend (checked once, manually).
  - Security headers are present (checked with `curl -I`).
- **Risk:** the redeploy runs about 13 commits of migrations against the hosted database. Take a Neon branch first, and do it in a quiet window.

### Phase B: production foundation

| Task | Priority | Depends on | Effort | Cost/month (est.) |
|---|---|---|---|---|
| B1. GitHub Actions CI: typecheck, unit, integration (PG and Redis services), builds, audit, secret scan. Branch protection (GitHub Pro, or a public repo). | P0 | A1 | 2–3 d | $0–4 |
| B2. Staging: Render staging service, a Neon branch or project, Key Value (free), and Vercel preview env vars pointing at staging (remove the production backend URL from the preview target) | P0 | B1 | 1–2 d | $7–20 |
| B3. Paid runtime: Render Standard web + worker (`MEDUSA_WORKER_MODE`), Render Key Value, private networking, pre-deploy migrations | P0 | A1 | 1–2 d | $42–60 |
| B4. Object storage: Medusa S3 file provider (S3, R2 or similar), CDN URL, migrate the generated images, fix the `generated_image` rows | P0 | B3 | 2–3 d | $0–5 |
| B5. Readiness: `/ready` that checks the DB, Redis and version SHA; storefront `/api/health`; set Render `healthCheckPath` to `/ready` | P0 | B3 | 0.5–1 d | $0 |
| B6. Production data: a new Neon production project on Launch, PITR 7 d, created empty and seeded only with reference data (region, channels, categories) | P0 | B3 | 1 d | $15–30 |
| B7. Environment guards: refuse to start with `DEMO_MODE` in production; payment-key/env mismatch checks; separate Vercel env scopes | P1 | B2 | 0.5–1 d | $0 |
| B8. Transactional email provider: password reset, order and vendor notifications | P0 for real users | B3 | 2–4 d | $0–20 |
| B9. Vercel Pro (commercial use), custom domains | P0 for commercial launch | — | 0.5 d | $20+ |

- **Outcome:** every change is tested, goes through staging, and lands on a stateless backend with durable media and state.
- **Acceptance criteria:**
  - A PR can't merge with a red check.
  - Staging has no production credentials (verified by an env var inventory).
  - Restarting the web instance loses no admin sessions or in-flight workflows.
  - Images survive a redeploy.
- **Risk:** the Redis and worker split changes runtime behaviour (scheduled jobs move to the worker). Run the full integration suite with Redis.

### Phase C: observability

| Task | Priority | Depends on | Effort | Cost/month |
|---|---|---|---|---|
| C1. Sentry for backend and storefront, release tags, PII scrubbing | P0 | B1 | 1 d | $0–26 |
| C2. Uptime monitors on the storefront, `/ready` and one synthetic checkout every 15 min (staging), with alerts to email or chat | P0 | B5 | 0.5 d | $0 |
| C3. Structured JSON logs with request IDs; a log drain if retention is too short | P1 | B3 | 1–2 d | $0–20 |
| C4. Business alerts: checkout failure spikes, `needs_review` suborders, webhook failures, 429 spikes, stale worker heartbeat, DB connections above 80% | P1 | C1, B3 | 1–2 d | $0 |

- **Outcome:** every failure listed in audit §7 has a named detector.
- **Acceptance criteria:** a chaos drill (stop the DB on staging, kill the worker, throw in a route) triggers an alert within 5 minutes.

### Phase D: performance and scaling (only where measurements justify it)

| Task | Priority | Depends on | Effort | Cost |
|---|---|---|---|---|
| D1. Load-test baseline (k6) against **staging only**: browse, search, cart, checkout; record p95 and error rates | P1 | B2 | 1–2 d | $0 |
| D2. Cache `storefront-config` (it changes rarely) and public catalog reads in the storefront | P1 | D1 | 1 d | $0 |
| D3. Explicit DB pool sizing and `pg_stat_statements` review; add indexes where needed | P2 | D1 | 1–2 d | $0 |
| D4. Image delivery through the CDN, with `next/image` and remote patterns where sensible | P2 | B4 | 1 d | $0 |
| D5. Second web instance once metrics show the need (needs B3 first) | P3 | D1, B3 | 0.5 d | +$25 |

- **Acceptance criteria:** documented p95 targets met at the expected launch load, plus a written "what breaks first" note with numbers.

### Phase E: disaster recovery

| Task | Priority | Depends on | Effort | Cost/month |
|---|---|---|---|---|
| E1. Nightly `pg_dump` to a bucket in a separate account (a worker job or GitHub Actions cron) | P0 | B4, B6 | 1 d | $1–5 |
| E2. Automatic pre-release Neon branch in the deploy pipeline | P0 | B1, B6 | 0.5 d | $0 |
| E3. Runbooks (see [disaster-recovery.md](disaster-recovery.md) §6) and a secrets inventory | P1 | — | 1–2 d | $0 |
| E4. First restore test, then monthly; record the measured RTO | P0 before launch | E1 | 0.5 d | $0 |

- **Acceptance criteria:**
  - A restore from the dump into a scratch branch passes the smoke tests.
  - The measured RTO is within target.

### Phase F: growth infrastructure (introduce only when triggered)

| Trigger | Change |
|---|---|
| p95 latency or CPU above target at sustained load | More web instances (Render manual or autoscaling) |
| Search becomes slow or limited | Dedicated search engine (Meilisearch or Algolia) behind the existing `catalog-search` module |
| Read load dominates | Neon read replica for catalog and search reads |
| Multiple teams or regulatory need | Terraform for Render, Vercel and Neon; SSO; audit logging |
| International traffic | Multi-region storefront caching; CDN for API GETs |

Kubernetes, a service mesh and microservices stay out of scope unless a concrete constraint appears that Render can't meet.

## 2. Proposed OpenSpec changes (not created)

Listed in recommended implementation order. Names follow the project's verb-first convention.

| # | Change name | Objective | Scope | Depends on | Risk | Priority |
|---|---|---|---|---|---|---|
| 1 | `release-hardened-baseline-to-hosted` | Make the hosted demo run the reviewed, hardened code without public credentials | Phase A1–A4 and A8: release checklist, Render env vars, demo credential rotation, media guard. No new features. | — | Medium: migrations on the hosted DB | **P0, first** |
| 2 | `add-ci-quality-gates` | Block untested code from `main` | Actions workflow, branch protection, audit and secret scan, migration validation script. **Carved out of** `establish-test-and-release-pipeline` (which keeps its regression, performance and API-contract scope). | 1 | Low | P0 |
| 3 | `harden-edge-and-rate-limit-identity` | Browser hardening and correct rate-limit keys | CSP and headers on both apps, backend header middleware, trusted client-IP forwarding from the storefront, progressive lockout | 1 | Medium: CSP can break the PayPal or Razorpay SDK, so start report-only | P1 |
| 4 | `add-staging-and-environment-separation` | No path from non-production to production data | Staging services, Vercel env scoping, `APP_ENV`, start-up guards, env var inventory doc | 2 | Low | P0 |
| 5 | `run-backend-on-durable-runtime` | Stateless backend: Redis-backed modules, server/worker split, paid plans | `render.yaml` with web, worker and Key Value; pre-deploy migrate; worker heartbeat | 1, 4 | Medium: behaviour moves to the worker | P0 |
| 6 | `move-media-to-object-storage` | Durable, CDN-served media | S3 file provider, URL migration for `generated_image` and product thumbnails, private prefix for future vendor documents | 5 | Medium: data migration of URLs | P0 |
| 7 | `add-readiness-and-health-checks` | Detect DB and Redis outages | `/ready`, storefront `/api/health`, Render health path, version SHA | 5 | Low | P0 |
| 8 | `add-production-observability` | Errors, uptime and alerts | Sentry on both apps, uptime monitors, structured logs, business alerts | 7 | Low | P0 |
| 9 | `establish-database-backup-and-recovery` | Defined RPO/RTO, tested restores | Neon paid plan, nightly dump job, pre-release branch automation, restore test procedure | 5, 2 | Low | P0 |
| 10 | `add-transactional-email` | Password reset and notifications | Notification module plus provider; templates; worker delivery | 5 | Medium: auth flow (password reset) | P0 for real users |
| 11 | `move-payments-server-side-with-webhooks` | Payments never trust the browser | Overlaps roadmap D10 (Razorpay): server-created orders, signed webhooks, reconciliation job | 5, 8 | High: checkout and money | P0 before real payments |
| 12 | `write-disaster-recovery-runbooks` | Repeatable recovery | Runbooks, secrets inventory, incident process, first game day | 9 | Low | P1 |
| 13 | `establish-performance-baseline` | Evidence-based scaling | k6 scripts against staging, caching of `storefront-config`, pool sizing, index review | 4, 8 | Low | P1 |
| 14 | `restrict-admin-access` | Reduce the admin attack surface | Separate admin hostname, access proxy or IP allow list, admin session lifetime | 5 | Medium | P2 |
| 15 | `scale-backend-horizontally` | Multiple web instances | Only when the triggers in Phase F fire | 5, 13 | Medium | P3 |

### Acceptance criteria per change (summary)

1. Deployed SHAs equal `main`. `payments` is present in the live config. No demo logins are listed. Published passwords are rejected.
2. A deliberately failing unit test blocks a PR merge. A committed fake secret fails the scan.
3. The CSP header is present (enforced after a clean report-only week). Rate-limit keys use the real client IP in an integration test with a forwarded header.
4. Staging and production share no credentials (inventory check). A preview deployment can't reach the production backend.
5. Restarting `medusa-server` keeps admin sessions and in-flight workflows. Scheduled jobs run on the worker only.
6. Images load from the CDN after two consecutive redeploys. No `localhost` URLs remain in the database.
7. Stopping the database on staging makes `/ready` return 503 within 30 s.
8. A thrown test error appears in Sentry with the release SHA. Uptime alerts reach the owner.
9. The restore from the latest dump passes the smoke tests. The measured RTO is documented.
10. A password reset email arrives through the provider on staging. Notifications are sent from the worker.
11. A forged client "captured" report is rejected. A webhook with a bad signature is rejected. The reconciliation job flags a payment that has no order.
12. Runbooks are reviewed, and one game day is completed and written up.
13. p95 and error-rate numbers are recorded for 100 and 1,000 virtual users on staging.
14. The admin isn't reachable without the access layer.
15. Two instances serve traffic with shared sessions and rate limits.

### Recommended first change

`release-hardened-baseline-to-hosted`. It costs nothing and removes the two critical findings (stale code, public credentials). It also
forces the release discipline that every later change depends on.
