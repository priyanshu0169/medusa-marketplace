# Tasks: Establish the NexaMart platform foundation (Phase 0)

Acceptance:
- Every scenario in `specs/local-infrastructure/spec.md` is checked, by the manual checks listed below.
- `backend npm run typecheck` passes.
- `npm run test:unit` passes.
- `npm run test:integration:http` passes both without and with `REDIS_URL`.

## 1. Compose services

- [x] 1.1 [backend] Add `infra/docker-compose.yml` with PostgreSQL 17, Redis 7 and Mailpit:
  - pinned tags;
  - ports bound to `127.0.0.1` (5434, 6380, 1025, 8025);
  - health checks;
  - a `pgdata` volume.
- [x] 1.2 Manual check:
  - `docker compose up -d` makes `docker compose ps` show all three services healthy.
  - http://localhost:8025 loads.
  - After `down` and `up`, the data is still there.

## 2. Configuration by environment

- [x] 2.1 [backend] `medusa-config.ts`: when `REDIS_URL` is set, add the Redis event bus, workflow engine, locking provider and caching provider, plus `projectConfig.redisUrl`. Read `MEDUSA_WORKER_MODE` and `DISABLE_MEDUSA_ADMIN`.
- [x] 2.2 [backend] Confirm whether the caching module needs a feature flag in 2.22. Record the result in `design.md` (decision 2).
- [x] 2.3 [backend] `package.json`: set `engines.node` to `>=22.22`.
- [x] 2.4 Verify: `npm run typecheck`, `npm run test:unit`.

## 3. Both configurations work

- [x] 3.1 Manual check: the backend migrates and seeds on the Compose database (5434); the storefront lists the products.
- [x] 3.2 Manual check: with `REDIS_URL` set, an admin session survives a backend restart, and a checkout routes to vendors.
- [x] 3.3 Manual check: with `DATABASE_URL` on 5433 and `REDIS_URL` unset, behaviour is unchanged.
- [x] 3.4 Run `npm run test:integration:http` without `REDIS_URL`, then with `REDIS_URL=redis://localhost:6380`. Record both results.

## 4. Documentation

- [x] 4.1 [docs] `backend/.env.template`: `DATABASE_URL` for Compose and for the fallback, `REDIS_URL`, `MEDUSA_WORKER_MODE`. Comments only; no real values.
- [x] 4.2 [docs] README §3: the Compose setup path, the embedded fallback, how to switch, and troubleshooting rows.
- [x] 4.3 [docs] Mark the matching items in `docs/LOCAL_DEVELOPMENT_PLAN.md` as done.

## 5. Verification follow-ups (from `/opsx:verify`)

- [x] 5.1 Manual check, real restart: with `REDIS_URL` set, an admin session created on the backend is still valid after that backend's whole process tree is stopped and started again.
- [x] 5.2 Manual check: `MEDUSA_WORKER_MODE=worker` serves neither the admin (`/app`) nor the Store and Admin APIs.
- [x] 5.3 Run the complete HTTP suite without `REDIS_URL` on the final Phase 0 code (default rate limits).
