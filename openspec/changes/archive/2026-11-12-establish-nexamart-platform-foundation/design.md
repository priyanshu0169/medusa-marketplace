# Design: Establish the NexaMart platform foundation (Phase 0)

## Context

- The PoC uses an embedded PostgreSQL 17 (`postgres/`, port 5433) and no Redis.
- `backend/medusa-config.ts` registers only the marketplace, mock-vendor and payment modules; everything else is Medusa's in-memory default.
- Docker 29.9.2 and Compose v5.6.1 are installed on the development machine. Port 9000 is taken by another local service.
- Decision D9 approves PostgreSQL, Redis and an email catcher in Docker Compose, without pgvector.

## Goals / Non-Goals

**Goals:**
- A standard local stack that mirrors production services.
- Configuration chosen only by environment variables.
- Zero behaviour change when the variables are unset.

**Non-Goals:**
- AI infrastructure, file storage, SMTP sending, a Medusa upgrade, deployment.

## Decisions

### 1. Compose file
- Images: `postgres:17-alpine`, `redis:7-alpine`, `axllent/mailpit`, each pinned to an exact tag at implementation time.
- Ports bound to `127.0.0.1` only. A named volume `pgdata`. Health checks: `pg_isready`, `redis-cli ping`, Mailpit's HTTP endpoint.
- The local PostgreSQL password is a documented throwaway value. The container is reachable only from localhost, and no real credentials go into the file.
- Port 5434 avoids the embedded database on 5433, so both can run during the transition.
- Redis uses host port **6380**. On the development machine, 127.0.0.1:6379 already belongs to another project's container (found during the clean-start check). Every host port can be overridden with `NEXAMART_PG_PORT`, `NEXAMART_REDIS_PORT`, `NEXAMART_SMTP_PORT` and `NEXAMART_MAIL_UI_PORT`.

### 2. Redis-backed modules by environment
`medusa-config.ts` builds the module list:

```ts
const redisUrl = process.env.REDIS_URL
modules: [
  ...existing,
  ...(redisUrl ? [
    { resolve: "@medusajs/medusa/event-bus-redis", options: { redisUrl } },
    { resolve: "@medusajs/medusa/workflow-engine-redis", options: { redis: { redisUrl } } },
    { resolve: "@medusajs/medusa/locking", options: { providers: [{ resolve: "@medusajs/medusa/locking-redis", id: "locking-redis", is_default: true, options: { redisUrl } }] } },
    { resolve: "@medusajs/medusa/caching", options: { providers: [{ resolve: "@medusajs/caching-redis", id: "caching-redis", is_default: true, options: { redisUrl } }] } },
  ] : []),
]
projectConfig.redisUrl = redisUrl            // admin session store
projectConfig.workerMode = process.env.MEDUSA_WORKER_MODE ?? "shared"
admin.disable = process.env.DISABLE_MEDUSA_ADMIN === "true"
```

- Option names were checked against the installed type definitions:
  - `event-bus-redis`, `locking-redis` and `caching-redis` take `redisUrl`.
  - `workflow-engine-redis` takes `redis.redisUrl`; `redis.url` is deprecated.
- **Caching module (confirmed during implementation):** no feature flag or extra package is needed in 2.22.1.
  - `@medusajs/medusa/caching` with the `@medusajs/medusa/caching-redis` provider loads, and the backend logs "Redis cache connection established successfully".
  - The caching package contains no feature-flag check.

### 3. Database selection
- Only `DATABASE_URL` selects the database. No code change is needed: Medusa reads the URL, and TLS is still switched on only by `sslmode=require` (Neon).
- `.env.template` shows both URLs, and the Compose one is active for new setups.
- Existing developers keep their `.env`. **We never edit `.env`.**

### 4. Tests in both configurations
- `npm run test:integration:http` runs once with `REDIS_URL` unset, the default `.env.test`.
- It then runs once with `REDIS_URL=redis://localhost:6380` exported in the shell.
- The integration runner creates its own database on the `.env.test` host (the embedded database), independent of Compose.

## Cross-layer impact
- No endpoint, response shape, page or cache changes.
- Storefront and admin are unaffected. Admin sessions persist across backend restarts when Redis is used.

## Data model changes
- None. The Compose database is created empty and migrated with the existing migrations.
- Moving between databases means reseeding. The demo data is synthetic, so no data migration or backfill is needed.

## Risks / Trade-offs

| Risk | Mitigation |
|---|---|
| A Redis-only behaviour difference (event ordering, workflow retries) breaks a flow that worked in memory | Run the full HTTP suite with Redis. Any difference is fixed or recorded before the change is archived |
| Docker not running produces confusing errors | README troubleshooting rows for ports 5434 and 6380 |
| Port conflicts | Documented `netstat` check; ports bound to loopback only |

## Migration Plan
1. Add the Compose file, config and docs.
2. Run both test configurations.
3. Rollback: unset `REDIS_URL` and point `DATABASE_URL` back at 5433. The code path is the same as today.

## Open Questions
- None. Caching was resolved (decision 2). Redis's host port is 6380 because another project uses 6379 on the development machine (decision 1).

## Verification notes
- Clean start: no nexamart containers or volumes existed; images pulled; all three services healthy after `docker compose up -d`.
- Persistence: 156 tables before and after `docker compose down` / `up`.
- Mailpit UI at http://localhost:8025 answered 200.
- Compose database migrated and seeded from empty (`db:migrate`, `npm run seed`, `medusa user`). Every Redis module reported its connection: event bus, workflow engine, locking, caching.
- With Redis, a Business-channel invoice checkout returned apex and brightline accepted and cedar pending (`awaiting_vendors`), as before. Redis held the event-bus and workflow queues, the rate-limit counters (`rl:*`) and the admin sessions (`sess:*`).
- **Session restart check:** another backend process held port 9100 during the check, so this instance ran on port 9200 and a second fresh process on 9300, against the same database and Redis. An admin session created on 9200 was accepted by the fresh 9300 process (200), and requests without a cookie got 401. A process with empty memory can only do that if the session is stored in Redis.
- **Real restart (after `/opsx:verify`):** with the stack back up after a machine reboot, the backend ran on 9200 with Redis. An admin session was created, the backend's whole process tree was stopped, and the port was confirmed closed. After a new start, the same cookie was accepted (200) and a request without it got 401.
- **Worker mode:** with `MEDUSA_WORKER_MODE=worker` the process answered only `/health` (200). `/app`, `/store/products` and `/admin/users/me` returned 404, because Medusa skips the API and admin entrypoints in worker mode. `DISABLE_MEDUSA_ADMIN` remains an explicit switch for split server deployments.
- **After the reboot,** the Compose containers came back on their own (`restart: unless-stopped`) with their data volumes intact.
