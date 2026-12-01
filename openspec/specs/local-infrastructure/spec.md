# local-infrastructure Specification

## Purpose
Runs the services the marketplace depends on locally (PostgreSQL, Redis and an email catcher) with Docker Compose, keeps the project-local PostgreSQL as a fallback, and switches Medusa to Redis-backed infrastructure only when configured.

## Requirements

### Requirement: Compose services
`infra/docker-compose.yml` SHALL start PostgreSQL 17 on `127.0.0.1:5434` with database `nexamart`, Redis 7 on `127.0.0.1:6380`, and Mailpit with SMTP on `127.0.0.1:1025` and a web UI on `127.0.0.1:8025`. Each service SHALL have a health check, and images SHALL be pinned to explicit tags. No service SHALL listen on a non-loopback interface.

#### Scenario: Fresh start
- **WHEN** a developer runs `docker compose up -d` in `infra/` on a machine with those ports free
- **THEN** `docker compose ps` shows the three services healthy, and http://localhost:8025 shows the Mailpit inbox

#### Scenario: Data survives a restart
- **WHEN** the services are stopped with `docker compose down` (without `-v`) and started again
- **THEN** the `nexamart` database still contains the previously migrated tables

### Requirement: Database choice and fallback
The backend SHALL run unchanged against either the Compose PostgreSQL (port 5434) or the embedded PostgreSQL (port 5433), selected only by `DATABASE_URL`. `backend/.env.template` SHALL document both connection strings.

#### Scenario: Compose database
- **WHEN** `DATABASE_URL` points at port 5434 and the developer runs `npx medusa db:migrate` and `npm run seed`
- **THEN** the backend starts on 9100 and the storefront catalog lists the seeded products

#### Scenario: Embedded fallback
- **WHEN** `DATABASE_URL` points at the embedded PostgreSQL on 5433 and `REDIS_URL` is unset
- **THEN** the backend starts and behaves exactly as before this change

### Requirement: Redis-backed modules
When `REDIS_URL` is set, the backend SHALL use Redis for the event bus, workflow engine, locking, caching and admin sessions. When it is unset, it SHALL use Medusa's in-memory defaults. The HTTP integration suite SHALL pass in both configurations.

#### Scenario: Admin session survives a backend restart
- **WHEN** `REDIS_URL` is set, an admin signs in at http://localhost:9100/app, and the backend process is restarted
- **THEN** the admin is still signed in after reloading the page

#### Scenario: Events go through Redis
- **WHEN** `REDIS_URL` is set and a checkout completes
- **THEN** the order is routed to its vendors as before, and Redis contains the event bus queue keys

### Requirement: Worker mode
The backend SHALL read its worker mode from `MEDUSA_WORKER_MODE` (`shared`, `server` or `worker`), defaulting to `shared`. In `worker` mode it SHALL not serve the admin dashboard.

#### Scenario: Default local mode
- **WHEN** `MEDUSA_WORKER_MODE` is unset
- **THEN** one backend process serves the API and admin and also runs subscribers and scheduled jobs

## Evidence
- Clean start, persistence across `down`/`up` and a machine reboot, Mailpit UI, and a migrate + seed of the empty Compose database: manual checks recorded in the archived change `2026-11-12-establish-nexamart-platform-foundation` (design, Verification notes).
- Redis-backed modules: a checkout routed to vendors through Redis queues; rate-limit counters and admin sessions stored in Redis; an admin session survived a full stop and start of the backend.
- Both configurations: the full HTTP suite passed without Redis (29/29) and with Redis (26/26 before the verification follow-ups, then the security and seed suites again, 18/18).
- Worker mode: a worker process served only `/health`; admin and APIs answered 404.

## Known Gaps
- Redis uses host port 6380 because 6379 is commonly taken; the Compose ports are overridable with `NEXAMART_*_PORT`.
- No automated test starts the Compose stack; its checks are manual.
- No SMTP notification provider yet (Phase 2); Mailpit receives nothing until then.
