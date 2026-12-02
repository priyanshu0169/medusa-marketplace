# Deployment strategy

Part of the [production readiness audit](production-readiness-audit.md). It covers the current process (§1–2) and the
proposed CI/CD workflow (§3–7). Nothing here has been implemented, and the
`openspec/changes/establish-test-and-release-pipeline` change already plans a CI workflow for Phase 7.
This document recommends moving the infrastructure-critical part of that work forward. See
[production-roadmap.md](production-roadmap.md).

> The diagrams in this document were drafted with AI assistance. Review them carefully before relying on them.

## 1. How deployments work today

| Question | Answer | Evidence |
|---|---|---|
| How does the backend deploy? | Render Blueprint (`render.yaml`) builds from GitHub `main`. Only changes under `backend/` trigger a build (`rootDir: backend`). | V-repo |
| How does the storefront deploy? | Vercel Git integration, root directory `storefront`, production branch `main` | Vercel API |
| Are deployments automatic? | Yes. A push to `main` deploys to production on both platforms (Render auto-deploy is the Blueprint default; the dashboard toggle is unverified). | V-repo, Vercel API |
| Do tests run before deploying? | **No.** There is no `.github/` directory, and neither platform runs tests. | V-repo |
| Can a build fail safely? | Partly. A failed build keeps the previous version serving on both platforms. **However**, Render runs `medusa db:migrate` inside the build command, so a build that fails *after* the migrations leaves the database migrated while old code serves it. | `render.yaml`, `DEPLOY-RENDER.md` |
| Can deployments be rolled back? | Vercel: instant rollback to the previous deployment, but only one deployment exists today. Render: redeploy a previous commit from the dashboard. **Neither rolls back the database.** | Vercel API, Docs |
| Do migrations run automatically? | Yes, in the build step: `--execute-safe-links --execute-safe-search`. Render's pre-deploy command is not available on the free plan. | `render.yaml` |
| Are migrations safe during deployment? | By convention only. The project's migrations add tables and columns, and drops live only in `down()`. Nothing enforces this, and no pre-migration backup or branch is taken. | `DEPLOY-RENDER.md`, migrations |
| Can frontend and backend become incompatible? | **Yes.** Each platform deploys independently on the same push. A storefront change that needs a new backend field can go live before the backend build (about 10 min) finishes. The storefront tolerates the missing `payments` field, so this is handled once, ad hoc. | `storefront/src/lib/medusa.ts` |
| Are deployment secrets scoped? | Render: per service; `JWT_SECRET` and `COOKIE_SECRET` are generated. Vercel: both variables target **production and preview**, so previews use the production backend. | `render.yaml`, Vercel API |
| Are approvals required? | **No.** Branch protection is unavailable (private repository on GitHub Free), and anyone with push access deploys to production. | `gh api` 403 |

## 2. Gaps

1. No quality gate between a commit and production.
2. Hosted code drifts from the repository: 13 unpushed commits and a large uncommitted working tree.
3. Migrations are coupled to the build and run without a pre-migration recovery point.
4. There is no staging environment, so migrations are first exercised against production.
5. The release order between backend and storefront is not controlled.
6. Nothing verifies health after a deploy beyond Render's static `/health`.
7. Rollback is undocumented and has never been rehearsed.

## 3. Target workflow

```mermaid
flowchart TD
  PR["1. Pull request to main"] --> Q["2–4. Quality: lint, format check, typecheck (backend, admin, storefront)"]
  Q --> UT["5. Unit tests (backend, storefront)"]
  UT --> IT["6. Integration tests: Postgres 17 + Redis service containers"]
  IT --> SEC["7. Security: npm audit (prod deps, fail on new high/critical),<br/>secret scan (gitleaks), dependency review"]
  SEC --> BLD["8. Build: medusa build, next build"]
  BLD --> MIG["9. Migration validation: migrate a fresh DB, then migrate<br/>a copy of the staging schema; reject destructive SQL in up()"]
  MIG --> MERGE{"Review + all checks green"}
  MERGE -->|merge| STG["10. Deploy to staging<br/>(Render staging services + Vercel preview with staging backend)"]
  STG --> SMK["11. Smoke tests: /ready, storefront-config, login,<br/>add to cart, checkout with test payment (Playwright subset)"]
  SMK --> APR{"12. Production approval<br/>(GitHub environment with required reviewer)"}
  APR --> PB["13a. Neon pre-release branch<br/>13b. Backend pre-deploy migrate → deploy server + worker"]
  PB --> PF["13c. Deploy storefront (promote the tested build)"]
  PF --> HC["14. Post-deploy checks: /ready, synthetic checkout,<br/>Sentry error-rate watch for 30 min"]
  HC -->|failure| RB["15. Rollback: previous Render deploy + Vercel instant rollback;<br/>database: forward-fix, or restore the pre-release branch"]
```

### Stage details

| # | Stage | Tooling | Fails the pipeline when |
|---|---|---|---|
| 1 | Pull request | GitHub, protected `main` (needs GitHub Pro, a Team plan, or a public repository), CODEOWNERS optional | — |
| 2–3 | Code quality and lint | ESLint and Prettier (none configured today; adding them is already planned in `establish-test-and-release-pipeline`) | There are lint errors |
| 4 | Type checking | `npm run typecheck` in `backend/` and `storefront/` | There are type errors |
| 5 | Unit tests | `backend: npm run test:unit`, `storefront: npm test` | Any test fails |
| 6 | Integration tests | `backend: npm run test:integration:http` with `services: postgres:17`, `redis:7` | Any test fails (these take 15–20 min; run them on PRs that touch `backend/`) |
| 7 | Security scanning | `npm audit --omit=dev --audit-level=high` (with a reviewed allow-list for the current Medusa transitive advisories), gitleaks, GitHub dependency review | A new high or critical advisory or a secret is found |
| 8 | Build validation | `npm run build` (backend), `next build` (storefront) | The build fails |
| 9 | Migration validation | Run `medusa db:migrate` on an empty DB and on a restored staging snapshot; a script greps generated `up()` SQL for `drop`, `rename` and `alter … type` | A destructive change appears without a `migration-approved` label |
| 10 | Staging deploy | Render deploy hook for the staging services; Vercel preview with staging env vars | The deploy fails |
| 11 | Smoke tests | Playwright smoke subset against staging | Any check fails |
| 12 | Approval | GitHub Environment `production` with a required reviewer | Not approved |
| 13 | Production deploy | Render deploy hook (pre-deploy command: migrate); Vercel promote | Failure triggers rollback |
| 14 | Post-deploy verification | `/ready` poll, synthetic journey, error-rate watch | Rollback |
| 15 | Rollback | See §5 | — |

Alternative with fewer moving parts: keep the Render and Vercel Git auto-deploys, but point production at a `production` branch
that only CI can push to after approval. Staging then auto-deploys from `main`. This is simpler, but it controls deployment order less.

## 4. Migration policy (expand and contract)

1. **Expand:** a release only adds nullable columns, new tables and new indexes. Large tables get `CREATE INDEX CONCURRENTLY`; a
   hand-written migration is needed for that.
2. **Migrate data** in a separate, idempotent script or workflow, never inside a long-running DDL transaction.
3. **Switch reads and writes** in the next release.
4. **Contract:** drop old columns at least one release later, after confirming no deployed version uses them.
5. Migrations run in Render's **pre-deploy command** on a paid plan, so a failed migration aborts the deploy and the old version keeps
   running unchanged.
6. A Neon branch `pre-release-<sha>` is created automatically before production migrations and kept for 7 days.
7. `down()` migrations are **not** used to roll back production. Restore the branch, or ship a forward fix.

## 5. Rollback strategy

| Failure | Action | Data impact |
|---|---|---|
| Storefront bug | Vercel instant rollback to the previous production deployment | None |
| Backend bug, no schema change | Redeploy the previous Render deploy | None |
| Backend bug after an additive migration | Redeploy the previous backend. The schema stays and old code ignores the new columns. | None |
| Bad data migration or destructive change | Stop writes (maintenance flag), restore the `pre-release-<sha>` branch or PITR to before the deploy, re-point `DATABASE_URL`, redeploy the previous version | Writes after the restore point are lost unless replayed. Decide within the 30-minute watch window. |
| Incompatible frontend and backend | Deploy order (backend first) plus backward-compatible APIs. If it still happens, roll back the storefront first. | None |

## 6. Deployment order and compatibility rules

- The backend always deploys first. The storefront deploys only after the backend's `/ready` reports the new version (expose the git SHA
  in `/ready`).
- API changes are additive. Removing a field takes two releases, and is marked **BREAKING** in the OpenSpec change, as the project already does.
- The storefront treats new backend fields as optional (the existing `payments?` pattern).

## 7. Immediate action needed before any pipeline

The repository has 13 unpushed commits and an uncommitted Phase 2 working tree. Before any CI or deployment work:

- Commit the working tree in reviewed, logical commits (not one large commit).
- Push it through a pull request. Pushing directly to `main` would immediately deploy to production, run migrations against the hosted
  database, and switch on behaviour the hosted environment has not been prepared for: CORS, `MEDUSA_BACKEND_URL` for file URLs, and
  `PAYPAL_CLIENT_SECRET`.
- Prepare the Render environment first, and push only when a redeploy is intended.
