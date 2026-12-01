# Proposal: Establish the NexaMart platform foundation (Phase 0)

## Why

The PoC runs on in-memory infrastructure: event bus, workflow engine, cache, locks and admin sessions. It also uses an embedded PostgreSQL
that only the PoC knows how to start. Later phases need:
- Redis, for background jobs, multi-instance safety, rate-limit counters and sessions;
- a standard PostgreSQL that matches production;
- an email catcher, for password reset and order emails.

Decision D9 approves Docker Compose for these, without pgvector or any AI infrastructure.

## What Changes

- **`infra/docker-compose.yml`:**

  | Service | Port | Notes |
  |---|---|---|
  | PostgreSQL 17 (`postgres:17.6-alpine`) | 5434 | Database `nexamart` |
  | Redis 7 (`redis:7.4-alpine`) | 6380 | Not 6379: other local projects commonly use it
  | Mailpit (`axllent/mailpit:v1.27`) | SMTP 1025, UI 8025 | Host ports overridable with `NEXAMART_*_PORT` |

  All ports are bound to `127.0.0.1`, images are pinned, and the services have health checks. There is no pgvector and no MinIO.
- **Redis-backed Medusa modules when `REDIS_URL` is set:** event bus, workflow engine, locking provider, caching provider and the admin session store (`projectConfig.redisUrl`).
  - Without `REDIS_URL`, the configuration is exactly as today (in-memory), so `npm run dev` with the embedded database keeps working.
- **Worker mode** is read from `MEDUSA_WORKER_MODE` (`shared` default; `server` and `worker` for production).
- **Environment documentation:** `backend/.env.template` documents every variable, with the Compose and embedded-fallback `DATABASE_URL` side by side. The README "Setup & run" section gains a Compose path and keeps the embedded path as the fallback. `.env.test` is unchanged.
- **Node engine range** `>= 22.22`, matching Medusa 2.22's requirement. Node 24 is already in use.
- No API, model, migration or behaviour change for any actor.

## Capabilities

### New Capabilities
- `local-infrastructure`: the Compose services, database choice and fallback, Redis-backed modules with in-memory fallback, and worker mode.

### Modified Capabilities
- None.

## Impact

- **Actors / channels:** none directly.
- **Backend:**
  - `medusa-config.ts`: modules and `redisUrl` chosen by environment.
  - `package.json`: engines.
  - Models, migrations, workflows, routes, links and admin: not affected.
- **Storefront:** not affected.
- **Seed/scripts:** not affected. The existing seed runs on either database.
- **README:** Compose setup, fallback, switching databases, troubleshooting.
- **Deployment files:** `render.yaml` and `DEPLOY-RENDER.md` are not changed by this change.
- **Touches checkout, payment, routing, inventory or authentication:** not their logic, but their infrastructure (events, workflows, locks, sessions). So the full HTTP integration suite runs once with Redis and once without. `design.md` covers this.

## Dependencies

- None. It is independent of `harden-authentication-and-access-control`; the rate limiter uses Redis when available.

## Out of Scope

- pgvector, an AI service, MinIO or S3 (deferred or later phases).
- The SMTP notification provider (Phase 2, with password reset).
- Medusa version upgrade (between phases, with the full suite).
- npm workspaces and the design system (Phase 2).
- Deployment.
