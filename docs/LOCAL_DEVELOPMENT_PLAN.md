# Local development plan

Date: 2026-11-05 · Status: **approved scope, revision 2.** There is no AI infrastructure: the RAG chatbot is deferred.
Commands under "Today" work now. Items marked *(Phase N)* arrive with that phase.

---

## 1. Ports

Checked on the development machine: **9000 is taken** by another local service (hence the PoC's 9100), and 5433 is the embedded PostgreSQL.

| Service | Port | Status |
|---|---|---|
| Medusa backend + admin (`/app`) | 9100 | ✅ today |
| Storefront (shop; also `/vendor` until Phase 4) | 8000 | ✅ today |
| Embedded PostgreSQL (`postgres/`) | 5433 | ✅ today. Kept as a fallback during the transition |
| Docker PostgreSQL 17 | 5434 | ✅ Phase 0 (`infra/docker-compose.yml`) |
| Redis 7 | 6380 | ✅ Phase 0. Not 6379: another local project uses it on this machine |
| Mailpit SMTP / web UI | 1025 / 8025 | ✅ Phase 0 |
| Vendor portal | 8001 | *(Phase 4)* |
| Medusa HTTP integration tests | 9111 | ✅ today |
| 8100 | — | Reserved for the future chatbot; not used |

Check the planned ports before the first `docker compose up` (PowerShell):
`netstat -ano | findstr "5434 6380 1025 8025 8001"`. An empty result means they are free.

## 2. Prerequisites

- Node **24** (Medusa 2.22 requires ≥ 22.22; the repository is tested on 24.22.1) and npm.
- Docker Desktop with Compose v2 for Phase 0+. This machine has Docker 29.9.2 and Compose v5.6.1.
- MS Edge for the Playwright demo.

## 3. Today: run the PoC (embedded database)

From README §3:

```powershell
cd .\postgres;   npm install; npm start                      # PostgreSQL 17 on 5433
cd .\backend;    npm install; copy .env.template .env
                         npx medusa db:migrate; npm run seed
                         npx medusa user -e admin@marketplace.example -p demo-admin-1
                         npm run dev                                  # :9100, admin at /app
cd .\storefront; npm install; copy .env.example .env.local
                         npm run demo                                 # :8000
```

## 4. Layout

```
medusa-marketplace/
├── infra/docker-compose.yml   postgres:17 · redis:7 · mailpit                  (Phase 0)
├── backend/                   Medusa (own lockfile, outside the npm workspace)
├── storefront/                shop :8000
├── vendor-portal/             vendor app :8001                                  (Phase 4)
├── packages/ui/               Tailwind + shadcn/ui components and tokens       (Phase 2)
├── e2e/                       Playwright: demo (screenshots); regression       (Phase 7)
├── postgres/                  embedded PostgreSQL fallback (5433)
└── package.json               npm workspaces: storefront, vendor-portal, packages/*, e2e   (Phase 2)
```

### 4.1 `infra/docker-compose.yml` (Phase 0, done; outline, see the file for pinned tags and port overrides)

```yaml
services:
  postgres:
    image: postgres:17-alpine            # pgvector is not needed now; see RAG_ARCHITECTURE.md §6 for the later image switch
    ports: ["127.0.0.1:5434:5432"]
    environment: { POSTGRES_USER: nexamart, POSTGRES_PASSWORD: nexamart-local, POSTGRES_DB: nexamart }
    volumes: [pgdata:/var/lib/postgresql/data]
    healthcheck: { test: ["CMD-SHELL", "pg_isready -U nexamart"], interval: 5s, retries: 20 }
  redis:
    image: redis:7-alpine
    ports: ["127.0.0.1:6380:6379"]
  mailpit:
    image: axllent/mailpit
    ports: ["127.0.0.1:1025:1025", "127.0.0.1:8025:8025"]
volumes: { pgdata: {} }
```

Ports bind to localhost only. The password is a throwaway value for that local container. Real credentials never go into the repository.
Exact image tags are pinned in the implementation.

## 5. Environment variables

Documented in `backend/.env.template`, `storefront/.env.example` and later `vendor-portal/.env.example`. Never copy real values into the repository.

| Service | Variable | Local value / note | Phase |
|---|---|---|---|
| backend | `DATABASE_URL` | Compose `postgres://nexamart:…@localhost:5434/nexamart`, or the embedded fallback on 5433 | 0 |
| backend | `REDIS_URL` | `redis://localhost:6380`. Unset means in-memory event bus, workflow engine, locks, cache and sessions, as today | 0 |
| backend | `RATE_LIMIT_ENABLED`, `RATE_LIMIT_*` | Enabled by default; limits documented in the template | 0 |
| backend | `DEMO_MODE` | `true` only on local machines (documented demo passwords are seeded only into local databases) | 0 |
| storefront | `DEMO_MODE` | `true` shows the demo login list on `/login` (server-side variable, not `NEXT_PUBLIC_`) | 0 |
| backend | `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM` | `localhost`, `1025`, a local sender (Mailpit) | 2 |
| backend | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | Test-mode keys; optional, because COD always works | 3 |
| storefront | `NEXT_PUBLIC_RAZORPAY_KEY_ID` | The key id is public by design | 3 |
| storefront / vendor-portal | `MEDUSA_BACKEND_URL` | `http://localhost:9100` | today |
| backend | `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_API_BASE` | Phase 0: **both** id and secret are needed for PayPal to be offered at all. Removed in Phase 3 | today → 3 |

## 6. Startup with Docker Compose (Phase 0, done)

```powershell
cd .\infra;      docker compose up -d
cd .\backend;    # point DATABASE_URL at :5434 and set REDIS_URL in your .env (see .env.template)
                         npx medusa db:migrate; npm run seed
                         npx medusa user -e admin@marketplace.example -p <local password>
                         npm run dev
cd .\storefront; npm run demo
# Mail: http://localhost:8025
```

**Switching back to the embedded fallback:** set `DATABASE_URL` back to the 5433 URL and unset `REDIS_URL`. The two databases are independent;
neither is migrated into the other, because the demo data is synthetic and can be reseeded.

## 7. Database and migrations

- **Model changes:** after changing a model, run `npx medusa db:generate <module>`. Review the generated file for any `DROP TABLE` that touches other modules, then run `npx medusa db:migrate` and commit the migration with its `.snapshot-*.json`.
- **Reset, Compose:** `docker compose down -v`, then `up -d`, migrate and seed.
- **Reset, embedded:** stop it, delete `postgres\data`, start, migrate and seed (README §3).

## 8. Seeding

| Command | What it does | Phase |
|---|---|---|
| `npm run seed` | Existing PoC seed (Meridian, USD). Skips itself if data exists | today |
| `npm run seed:nexamart -- small\|full` | India dataset (`small` for daily work; `full` per DATABASE_DESIGN.md §6) | 1, 6 |
| `npx medusa exec ./src/scripts/retire-usd-demo.ts` | Unpublishes and labels the USD demo data as retired (no order deletion) | 1 |

All seeders are deterministic and idempotent, and every record is labelled as demonstration data.

## 9. Quality commands

| Command | Runs | Phase |
|---|---|---|
| `cd backend; npm run typecheck; npm run test:unit` | Server + admin types; unit tests (no DB) | today |
| `cd backend; npm run test:integration:http` | HTTP suites on a throwaway database (needs a PostgreSQL; 15–20 min) | today |
| `cd storefront; npm run typecheck; npm test; npm run build` | Types, `node:test` rule tests, production build | today |
| `npm run check` (root) | All of the above that run without a database | 7 |
| `npm run test:e2e` | Playwright regression journeys | 7 |

## 10. Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| `ECONNREFUSED 127.0.0.1:5433` | Embedded PostgreSQL stopped (for example after a reboot) | `cd postgres && npm start`, or use the Compose database |
| `ECONNREFUSED 127.0.0.1:5434` / `:6380` | Compose services not running | `cd infra && docker compose up -d`; `docker compose ps` |
| `EADDRINUSE :9100 / :8000` | An old server is still running | `netstat -ano \| findstr :9100`, then stop that PID |
| Storefront: "We can't reach the store right now" | Backend down or the wrong `MEDUSA_BACKEND_URL` | Start the backend; check `.env.local` |
| `429 Too many requests` while testing sign-in | Rate limit reached | Wait for `Retry-After`, or raise `RATE_LIMIT_*` locally (never disable in production) |
| PayPal option missing at checkout | Phase 0: PayPal is offered only with both client id **and** secret | Add the sandbox secret to `backend/.env`, or use invoice (Business) |
| Demo logins not listed on `/login` | `DEMO_MODE` not set in `storefront/.env.local` | Add `DEMO_MODE=true` locally |
| Admin logged out after restart | In-memory sessions (no `REDIS_URL`) | Set `REDIS_URL` |
| Emails don't arrive (Phase 2+) | Mailpit not running or SMTP variables unset | `docker compose up -d mailpit`; http://localhost:8025 |
| Git Bash turns `/path` arguments into Windows paths | MSYS path conversion | Prefix the command with `MSYS_NO_PATHCONV=1`, or use PowerShell |
| HTTP integration suite very slow | It boots a second app and database | Stop `npm run dev` on low-RAM machines; expect 15–20 min |
