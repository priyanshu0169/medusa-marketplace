# Disaster recovery and business continuity

Part of the [production readiness audit](production-readiness-audit.md). §1 assesses what exists today, and §2–6 propose a
policy. Nothing has been implemented or tested.

## 1. Current state

| Capability | Exists? | Evidence |
|---|---|---|
| Database point-in-time restore | **Probably**, from Neon's free plan: a 6-hour history window capped at 1 GB of change history. The plan in use is unverified. | `DEPLOY-RENDER.md`; Neon plan docs |
| Logical or off-site backups | **No** | No backup job or script in the repo. `postgres/backups/` covers the local database only. |
| Restore procedure | **No** written procedure, never tested | — |
| Pre-migration recovery point | **No**. Migrations run in the Render build with no branch or snapshot first. | `render.yaml` |
| Media backup | Not applicable to the deployed version, which has no file module. At `HEAD`, media lives on the instance's local disk, which Render discards on every deploy. | `medusa-config.ts` |
| Infrastructure as code | Partial. `render.yaml` describes the backend. Vercel settings and Neon exist only in dashboards. | V-repo |
| Secrets inventory and rotation procedure | **No** | — |
| Incident response process | **No** | — |
| Defined RPO and RTO | Draft targets only, in `docs/DEPLOYMENT_PLAN.md` §5 (RPO ≤ 24 h, RTO ≤ 4 h), not implemented | Docs |

**Worst-case data loss today:**

- If Neon's history window applies: anything older than 6 hours that is then corrupted or deleted can't be recovered.
- If the Neon project itself is deleted or lost: **everything**, because no copy exists outside Neon.

## 2. Scenario assessment

| Scenario | What happens today | Recovery today | Target recovery |
|---|---|---|---|
| **Database unavailable** (Neon outage or compute suspended) | Every API call that touches the database fails. Render's static `/health` still answers `OK`, so the instance isn't restarted and no alert fires. The storefront shows its error page. | Wait for Neon. Nobody is notified. | `/ready` fails, the uptime alert fires, and the storefront shows a maintenance page. Recovery depends on Neon's SLA; for a regional outage, restore the latest dump to a new project (RTO hours). |
| **Database corrupted or bad migration** | A migration runs in the build. A failure mid-way leaves a partially migrated schema while old code serves it. | Neon PITR within 6 h, by hand and untested | Restore the `pre-release-<sha>` branch or PITR (RPO minutes), then redeploy the previous version (RTO under 1 h) |
| **Accidental data deletion** (admin deletes products or orders; a bad script) | Soft deletes cover some Medusa entities. Hard deletes and updates are permanent. | PITR within 6 h, into a branch, then copy rows back by hand | Restore a branch to the moment before the deletion and copy back the affected rows (runbook) |
| **Failed deployment** | The previous version keeps serving if the build fails. If migrations already ran, the schema has moved on. | Redeploy the previous commit | §5 of [deployment-strategy.md](deployment-strategy.md) |
| **Backend outage** (crash, OOM on 512 MB, Render incident) | A single instance, so a full API outage. Free-tier sleep adds about 1 min of cold start. In-memory event bus and workflow state are lost, and admin sessions drop. | Render restarts the instance automatically | A paid instance plus a Redis-backed workflow engine (state survives), alerting, and a second instance at Tier 3 |
| **Redis outage** (target architecture) | Not applicable today. Once Redis exists, Medusa's event bus, workflow engine and locks fail. The rate limiter is designed to *fail open* (`rate-limit/middleware.ts`), so requests still pass without limits. | — | Managed Key Value with persistence; alert on connection errors; treat Redis as recoverable state, never the only copy of business data |
| **Hosting-provider outage** (Render or Vercel region) | Full outage of that tier | None | Accept this at Tier 2 and document it. At Tier 3, consider a warm standby backend in a second region using the latest dump. |
| **Compromised credentials** | No rotation procedure. Demo passwords are public. JWTs are stateless, so stolen tokens stay valid until they expire. | Manual | Runbook: rotate `JWT_SECRET` (invalidates all tokens), `COOKIE_SECRET`, the DB password and API keys; revoke sessions in Redis; review logs |
| **Payment service disruption** | PayPal outage means PayPal checkout fails, while COD and invoice still work at `HEAD`. Without webhooks, a capture whose order creation failed is **not detected**. | Manual reconciliation in the PayPal dashboard | Webhooks plus a nightly reconciliation job that flags payments without orders; the provider can be switched off with a feature flag |
| **Loss of uploaded media** | `HEAD`: every Render deploy or restart wipes `backend/static`, and the database keeps dead URLs. | Regenerate (generated SVGs are deterministic, but the `generated_image` table thinks they still exist) | Object storage with versioning; media re-upload runbook |

## 3. Recommended backup policy

| Layer | Tier 2 (small launch) | Tier 3 (growth) |
|---|---|---|
| Neon PITR | Launch plan, **7-day** history window | Scale plan, **14–30 days** |
| Pre-release branch | Created automatically before every production migration, kept 7 days | Same |
| Logical dump | Nightly `pg_dump -Fc` to a bucket in a **different provider account**, encrypted, 30 daily plus 12 monthly copies | Every 6 h, plus a weekly copy kept a year |
| Media | Bucket versioning; 30-day non-current version retention | Cross-region replication |
| Config | `render.yaml` in Git; Vercel and Neon settings documented in a runbook; secrets inventory (names, owners, rotation date) | IaC for Vercel and Neon (Terraform providers) if the team grows |

## 4. Recovery objectives

| Tier | RPO (data loss) | RTO (downtime) | Notes |
|---|---|---|---|
| Tier 1, demo (today) | Undefined. Effectively up to 6 h, or total loss. | Undefined | Acceptable only for synthetic data |
| Tier 2, small launch | **≤ 15 min** for database incidents (PITR); **≤ 24 h** if the whole Neon account is lost (nightly dump) | **≤ 4 h** | Aligns with `DEPLOYMENT_PLAN.md` but tightens the database RPO, because PITR makes it cheap |
| Tier 3, growth | ≤ 5 min / ≤ 6 h | ≤ 1 h | Needs runbooks rehearsed quarterly and on-call |

## 5. Restore testing

- **Monthly:** restore the latest nightly dump into a scratch Neon branch, run `medusa db:migrate` (expect no-op), and run the smoke
  checks. Record the duration as the measured RTO.
- **Quarterly:** a full game day. Restore PITR to a timestamp, point staging at it, and do one rollback rehearsal.
- **After every schema-heavy release:** confirm the pre-release branch exists and can be opened.

## 6. Incident response (minimum process)

1. **Detect:** uptime alert, Sentry alert or a user report.
2. **Declare:** one incident owner, and a shared channel or document with timestamps.
3. **Stabilise:**
   - Roll back (see [deployment-strategy.md](deployment-strategy.md) §5).
   - Disable features with flags: payment provider, reviews.
   - Put up a maintenance page.
4. **Communicate:** customers through a status note; the payment provider if payments are affected.
5. **Recover:** use the runbook for the scenario in §2.
6. **Review:** write a blameless post-incident note within 5 working days, with actions tracked as OpenSpec changes or issues.

Runbooks to write. These belong to the `disaster-recovery-runbooks` change in [production-roadmap.md](production-roadmap.md).

- Database restore: PITR, branch and dump.
- Bad migration.
- Credential compromise and rotation.
- Payment reconciliation.
- Media restore.
- Provider outage.
