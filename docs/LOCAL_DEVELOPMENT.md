# Local development

## Prerequisites

| Tool | Version |
|---|---|
| Node.js | 22.22 or newer (`backend/package.json` `engines`); tested on Node 24 |
| npm | Bundled with Node (each app has its own `package-lock.json`) |
| Docker Desktop | For PostgreSQL, Redis and Mailpit (recommended) |
| Git | Any recent version |

The backend's first `npm install` is large and memory-hungry; close other heavy applications if it fails.

## Ports

| Service | Address |
|---|---|
| Storefront and vendor portal | http://localhost:8000 (portal at `/vendor`) |
| Backend API | http://localhost:9100 |
| Medusa Admin | http://localhost:9100/app |
| PostgreSQL (Compose) | 127.0.0.1:5434 |
| Redis (Compose) | 127.0.0.1:6380 |
| Mailpit | SMTP 127.0.0.1:1025, UI http://localhost:8025 |
| PostgreSQL (embedded fallback) | 127.0.0.1:5433 |
| HTTP integration test server | 9111 |

Compose host ports can be changed in `infra/.env` (see `infra/.env.example`).

## 1. Supporting services

**Option A: Docker Compose (recommended)**

```bash
cd infra
docker compose up -d
docker compose ps        # all three services "healthy"
# stop: docker compose down     wipe data: docker compose down -v
```

**Option B: embedded PostgreSQL, no Docker**

```bash
cd postgres
npm install
npm start                # PostgreSQL 17 on 127.0.0.1:5433 (user medusa / medusa, database medusa_poc)
# later: npm run stop / npm run status
```

Then, in `backend/.env`, switch `DATABASE_URL` to the commented 5433 line and remove `REDIS_URL`; Medusa then uses
in-memory modules. `postgres/package.json` uses the Windows binary package `@embedded-postgres/windows-x64`; on macOS
or Linux, swap it for the matching platform package or use any local PostgreSQL 15+.

## 2. Backend

```bash
cd backend
npm install
cp .env.template .env                 # Windows: copy .env.template .env
npx medusa db:migrate
npm run seed                          # NexaMart India dataset, about 60 products
# npm run seed -- full                # 264 products
npx medusa user -e admin@marketplace.example -p <choose-a-password>
npm run dev                           # http://localhost:9100 and http://localhost:9100/app
```

| Command | What it does |
|---|---|
| `npm run seed` / `npm run seed:nexamart -- small\|full` | India region, simulated GST, channels, categories, brands, vendors, products, images, customers and business applications. Safe to rerun; refuses `NODE_ENV=production` |
| `npm run seed:legacy` | Legacy USD fixture used by the HTTP tests and the hosted demo. Skips itself once vendors exist |
| `npm run backfill:ownership` | For databases created before Phase 1: owner links, vendor stock locations, moderation records |
| `npm run retire:usd` | Unpublishes the legacy USD products and makes India the default region (`-- undo` restores) |
| `npm run search:reindex` | Rebuilds the product search read model |
| `npm run build` / `npm run start` | Production build and server |

## 3. Storefront and vendor portal

```bash
cd storefront
npm install
cp .env.example .env.local            # Windows: copy .env.example .env.local
npm run dev                           # http://localhost:8000 (compiles pages on first visit)
npm run demo                          # production build + server; faster for demos
```

## Demo accounts

These logins exist only when the seed runs against a local database (`localhost`, `127.0.0.1` or `::1`). Seeding any
other database gives every login a random password, printed once by the seed. With `DEMO_MODE=true` in
`storefront/.env.local`, the sign-in pages list them. Never set `DEMO_MODE` on a hosted deployment.

| Role | Where | Login | Password |
|---|---|---|---|
| Shopper (consumer) | `/login` | `asha.rao@example.in` | `nexamart-shopper-1` |
| Business buyer (verified) | `/login` | `purchase@ganesh-traders.example.in` | `nexamart-business-1` |
| Business buyer (pending) | `/login` | `accounts@kaveri-foods.example.in` | `nexamart-business-2` |
| Vendor (any of the 15, e.g. Ganesh Electronics) | `/vendor` | `ganesh-electronics@sellers.example.in` | `nexamart-vendor-1` |
| Admin | `/app` | the user you created with `npx medusa user` | your password |

All seeded people, companies and addresses are synthetic and use reserved `.example` domains.

## 4. Tests and quality checks

```bash
cd backend
npm run test:unit                     # fast, no database
npm run typecheck                     # server + admin
npm run test:integration:http         # needs PostgreSQL; boots its own app on 9111 with a throwaway database (15–20 min)

cd ../storefront
npm test
npm run typecheck
npm run build

cd ../e2e                             # needs the database, backend and storefront running
npm install
npm run demo                          # legacy-fixture walkthrough; refreshes demo/screenshots
npm run storefront                    # Phase 2 journeys at desktop, tablet and mobile sizes (NexaMart seed)

# from the repository root
openspec validate --specs             # requires: npm install -g @fission-ai/openspec@1.15.0
```

The Playwright scripts sign in to the admin as `admin@marketplace.example` with `ADMIN_PASSWORD` (default
`demo-admin-1` for local databases), so create the local admin with those values or export `ADMIN_PASSWORD`.

The HTTP integration tests read `backend/.env.test` (PostgreSQL on 5433, user `medusa`). Run them a second time with
`REDIS_URL=redis://localhost:6380` exported to cover the Redis configuration. The Playwright config uses the locally
installed Microsoft Edge.

## 5. Resetting data

- Compose: stop the backend, run `docker compose down -v && docker compose up -d` in `infra/`.
- Embedded: stop the backend, `npm run stop` in `postgres/`, delete `postgres/data`, then `npm start`.

Then repeat `db:migrate`, `seed` and `medusa user`.

## 6. Troubleshooting

| Symptom | Cause |
|---|---|
| `ECONNREFUSED 127.0.0.1:5434` or `:6380` | Compose services aren't running (`docker compose ps`) |
| `ECONNREFUSED 127.0.0.1:5433` | The embedded PostgreSQL stopped, for example after a reboot |
| `429 Too many requests` while testing sign-in | Rate limits; see `RATE_LIMIT_*` in `backend/.env.template` |
| PayPal missing at checkout | The backend needs both `PAYPAL_CLIENT_ID` and `PAYPAL_CLIENT_SECRET` (sandbox) |
| First clicks are slow | `npm run dev` compiles each page on first visit; use `npm run demo` |
