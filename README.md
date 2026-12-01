# NexaMart: Multi-Vendor Marketplace Platform

[![CI](https://github.com/priyanshu0169/medusa-marketplace/actions/workflows/ci.yml/badge.svg)](https://github.com/priyanshu0169/medusa-marketplace/actions/workflows/ci.yml)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![MedusaJS](https://img.shields.io/badge/MedusaJS-2.22.1-7C3AED)
![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17-4169E1?logo=postgresql&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-7.4-DC382D?logo=redis&logoColor=white)
![Docker Compose](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)

NexaMart is a full-stack multi-vendor marketplace platform built with MedusaJS and Next.js. It supports consumer and
business shopping, vendor onboarding and management, product moderation, vendor inventory, business-buyer
verification and marketplace order workflows, configured for the Indian market (INR, simulated GST, cash on delivery).

> **Project status: active development, not production-ready.** NexaMart is a production-oriented portfolio project.
> Phases 0 and 1 are implemented, tested and archived in OpenSpec. Phase 2 (customer storefront) is being built.
> All products, vendors and buyers are synthetic. No real money moves: payments are cash on delivery,
> pay-by-invoice or a PayPal **sandbox**. See [Known limitations](#known-limitations).

---

## Contents

- [Project status](#project-status)
- [Live demo](#live-demo)
- [Features](#features)
- [Architecture](#architecture)
- [Technology stack](#technology-stack)
- [Screenshots](#screenshots)
- [Local development](#local-development)
- [Environment configuration](#environment-configuration)
- [Testing](#testing)
- [OpenSpec workflow](#openspec-workflow)
- [Roadmap](#roadmap)
- [Security](#security)
- [Known limitations](#known-limitations)
- [Documentation](#documentation)
- [License](#license)

## Project status

| Phase | Scope | State |
|---|---|---|
| Baseline | Multi-vendor order split, vendor portal, vendor onboarding, buyer accounts, product pages | Done |
| 0 | Security hardening (payment verification, rate limits, buyer views without internal economics), Docker Compose, Redis | Done, archived |
| 1 | India market (INR, simulated GST), catalog taxonomy, brands, attributes, product moderation, vendor ownership and stock locations, business verification, cash on delivery, NexaMart seed | Done, archived |
| 2 | Customer storefront: PostgreSQL search, homepage, category and seller pages, reviews, wishlist, account and addresses, Tailwind design system | **In progress.** Code, unit tests and type checks are in place; the OpenSpec change is not yet verified or archived |
| 3–7 | Checkout and fulfilment, separate vendor portal app, commission and payouts, admin operations, production hardening | Planned ([roadmap](#roadmap)) |

## Live demo

| | URL |
|---|---|
| Storefront (Vercel) | https://medusa-marketplace-storefront.vercel.app/ |
| Backend and Medusa Admin (Render) | https://medusa-marketplace-backend-u59h.onrender.com/app/login |

These are hosted **demo environments**. Their data and availability can change at any time.

- The hosted demo runs an **earlier build with the legacy demo fixture** (USD, "Meridian" branding). It does not yet
  show the NexaMart India catalog or the Phase 2 storefront. Run the project locally to see the current state.
- The backend runs on Render's free tier and sleeps after 15 minutes without traffic. The first request after
  that can take about a minute.
- Demo credentials are not published. Locally seeded databases get documented demo logins
  ([Local development](docs/LOCAL_DEVELOPMENT.md#demo-accounts)).

## Features

Full descriptions, with the rules behind each feature, are in [docs/FEATURES.md](docs/FEATURES.md).

### Implemented

**Marketplace core**
- **Multi-vendor orders:** one mixed-vendor cart becomes one Medusa order (the parent order) plus one suborder per
  vendor, with price, commission and payout snapshots per line.
- **Pluggable vendor integrations:** each suborder is routed through the vendor's adapter (mock API vendors or the
  vendor portal), with idempotency keys, an audit log of every attempt and a "retry safely" path that never creates
  duplicate vendor orders.
- **Consumer and Business channels:** two Medusa sales channels with their own publishable keys; channel visibility
  is enforced by the backend.

**Vendors**
- **Onboarding:** self-service vendor registration, then admin approval or rejection.
- **Vendor portal** (`/vendor`): catalog upload by CSV (validated in the browser and again on the server) or one
  product at a time, price and stock editing, and an order inbox to accept or reject each suborder against real stock.
- **Ownership and isolation:** every product is linked to its vendor, each vendor has its own stock location, and a
  vendor can only see and act on its own products and suborders (other vendors' records answer 404).
- **Inventory:** Medusa inventory with checkout reservations. Accepting deducts stock and consumes the reservation;
  rejecting releases it.

**Catalog and moderation**
- **Taxonomy:** three-level categories, brands, GST slab and HSN code per category, and category-specific
  attributes inherited by child categories.
- **Product moderation:** vendor products stay hidden until approved. Changing the title, category, brand,
  attributes or images of an approved product sends it back to review. Concurrent admin decisions are locked (409).
- **Generated product images:** deterministic SVG images for products without a photo, stored through Medusa's
  File module.

**India market and payments**
- **INR pricing** with tax-inclusive prices and **simulated GST** slabs (0, 5, 12, 18, 28%).
- **Cash on delivery** as a Medusa payment provider; **pay by invoice** for verified business buyers.
- **Business-buyer verification:** GSTIN format, state-code and checksum validation, then admin approval into a
  "Verified businesses" customer group. Business-channel checkout requires it.
- **PayPal sandbox** (optional): every capture is verified server-side with PayPal's API and bound to the cart.

**Admin (Medusa Admin extensions)**
- **Marketplace** page: vendor applications, vendor registry, parent orders and suborders, submission audit log,
  safe retry.
- **Approvals** page: product moderation and business verifications (plus review moderation, Phase 2).
- **Catalog** page: brands, category metadata (GST, HSN) and attribute definitions.
- An order-detail widget showing each order's vendor suborders.

**Platform**
- **Authentication and authorization:** Medusa `emailpass` auth for customers, a custom `vendor` actor type for
  vendors, and Medusa Admin for staff. Shopper responses never include commission, payout or fee data.
- **Redis-backed rate limiting** for sign-in, registration, password reset and checkout, with lockout after
  repeated failures.
- **Redis-backed Medusa modules** (event bus, workflow engine, locking, cache, admin sessions) when `REDIS_URL` is
  set, and in-memory defaults when it isn't.
- **Docker Compose** for PostgreSQL 17, Redis 7.4 and Mailpit.
- **Seeded demo dataset:** 15 vendors, 71 categories, 60 brands, about 60 products (264 with `-- full`), customers
  and business applications. Deterministic and safe to rerun.

### In progress (Phase 2)

PostgreSQL full-text and trigram search with typo correction and facets, homepage sections, category and seller
pages, product reviews with verified-purchase badges, wishlist, recently viewed products, customer profile and
address book, and a Tailwind CSS v4 design system for the shop. See
[`openspec/changes/build-customer-storefront`](openspec/changes/build-customer-storefront).

### Planned

Order fulfilment, shipping and returns; Razorpay; a separate vendor portal application with team members;
commission rules and simulated vendor payouts; an admin operations dashboard with staff roles; a CI/CD release
pipeline; and a future RAG chatbot integration. See [docs/ROADMAP.md](docs/ROADMAP.md).

## Architecture

```mermaid
flowchart LR
  subgraph Clients
    Shopper["Shopper<br/>(Consumer / Business)"]
    Vendor["Vendor"]
    Staff["Marketplace staff"]
  end

  subgraph Storefront["Next.js 16 storefront :8000"]
    Shop["Shop pages<br/>(App Router, server actions)"]
    Portal["Vendor portal<br/>/vendor"]
  end

  subgraph Backend["Medusa 2.22.1 backend :9100"]
    StoreAPI["Store API<br/>+ /store/marketplace/*"]
    VendorAPI["Vendor API<br/>/vendors/me/*"]
    AdminAPI["Admin API<br/>+ /admin/marketplace/*"]
    AdminUI["Medusa Admin /app<br/>+ Marketplace, Approvals, Catalog"]
    Workflows["Workflows<br/>checkout split, routing, moderation,<br/>verification, onboarding"]
    Modules["Custom modules<br/>marketplace, catalog-ext, catalog-search,<br/>engagement, cod, paypal, mock-vendor"]
    Core["Medusa core modules<br/>products, pricing, carts, orders,<br/>inventory, customers, auth, payments"]
  end

  PG[("PostgreSQL 17")]
  Redis[("Redis 7.4<br/>events, workflows, locks,<br/>cache, sessions, rate limits")]
  Adapters["Vendor adapters<br/>mock APIs / vendor portal"]

  Shopper --> Shop
  Vendor --> Portal
  Staff --> AdminUI
  Shop -- "publishable key + customer JWT" --> StoreAPI
  Portal -- "vendor JWT" --> VendorAPI
  AdminUI --> AdminAPI
  StoreAPI --> Workflows
  VendorAPI --> Workflows
  AdminAPI --> Workflows
  Workflows --> Modules
  Workflows --> Core
  Workflows --> Adapters
  Modules --> PG
  Core --> PG
  Workflows -. "when REDIS_URL is set" .-> Redis
```

- **Medusa backend** (`backend/`): native Medusa handles products, pricing, carts, orders, inventory, customers,
  auth and payments. Marketplace behaviour lives in custom modules, module links and workflows.
- **Next.js storefront** (`storefront/`): an API-driven App Router app using `@medusajs/js-sdk` and server actions.
  It talks to the backend only through HTTP. The vendor portal is part of the same app under `/vendor`
  (a separate app is planned for Phase 4).
- **Medusa Admin** with custom routes and a widget (`backend/src/admin/`).
- **Authorization:** the publishable key selects the sales channel; customer and vendor JWTs carry separate actor
  types; vendor routes scope every query to the authenticated vendor.
- **Future RAG chatbot:** a separate service that calls the public APIs with a shopper's or vendor's own token.
  Nothing AI-related is built yet ([docs/RAG_ARCHITECTURE.md](docs/RAG_ARCHITECTURE.md)).

Details, the checkout sequence and the data model are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Technology stack

| Area | Technology |
|---|---|
| Language | TypeScript 5 |
| Backend | MedusaJS 2.22.1 (Node.js ≥ 22.22, tested on Node 24), Zod validation |
| Storefront | Next.js 16 (App Router), React 19, `@medusajs/js-sdk` |
| Styling | Tailwind CSS 4, shadcn-style primitives (`class-variance-authority`, `tailwind-merge`), Lucide icons |
| Admin | Medusa Admin with custom routes and widgets (React 18, `@medusajs/ui`) |
| Database | PostgreSQL 17 (full-text search and `pg_trgm` for product search) |
| Cache and queues | Redis 7.4 via `ioredis` and Medusa's Redis modules |
| Local infrastructure | Docker Compose (PostgreSQL, Redis, Mailpit), or an embedded PostgreSQL fallback |
| Testing | Jest 29 (unit and HTTP integration), Node test runner (storefront), Playwright 1.64 (end-to-end) |
| Spec-driven development | OpenSpec 1.15 |
| Hosting (demo) | Render (backend), Neon (PostgreSQL), Vercel (storefront) |

## Screenshots

These screenshots come from the running application, captured by the Playwright demo script
(`e2e/demo.spec.ts`). They show the **earlier build with the legacy demo fixture** (USD, "Meridian" branding).
Screenshots of the NexaMart India storefront and the Phase 2 pages are still to be captured; see
[docs/screenshots](docs/screenshots/README.md).

| Product page | Vendor portal: order inbox | Admin: Marketplace page |
|---|---|---|
| ![Product detail page with variants and seller](demo/screenshots/21-product-detail-page.png) | ![Vendor portal order inbox with stock check](demo/screenshots/04-vendor-portal-inbox.png) | ![Medusa Admin marketplace extension with vendor applications](demo/screenshots/07-admin-marketplace.png) |

All 21 demo screenshots, with a walkthrough, are in [demo/](demo/DEMO-SCRIPT.md).

## Local development

Full guide: [docs/LOCAL_DEVELOPMENT.md](docs/LOCAL_DEVELOPMENT.md).

**Prerequisites:** Node.js 22.22 or newer (tested on 24), npm, Docker Desktop (or use the embedded PostgreSQL fallback
in `postgres/`), and Git.

```bash
# 1. Supporting services: PostgreSQL 17 (127.0.0.1:5434), Redis (6380), Mailpit (1025, UI on 8025)
cd infra
docker compose up -d

# 2. Backend: API on http://localhost:9100, admin on http://localhost:9100/app
cd ../backend
npm install
cp .env.template .env            # local defaults; see "Environment configuration"
npx medusa db:migrate
npm run seed                     # NexaMart India dataset (add "-- full" for 264 products)
npx medusa user -e admin@marketplace.example -p <choose-a-password>
npm run dev

# 3. Storefront and vendor portal: http://localhost:8000 and http://localhost:8000/vendor
cd ../storefront
npm install
cp .env.example .env.local
npm run dev                      # or: npm run demo (production build + server)
```

## Environment configuration

Every environment file is git-ignored. Only the templates are committed, and they contain placeholders or throwaway
local values.

| File | Variable | Purpose |
|---|---|---|
| `backend/.env` (from `.env.template`) | `DATABASE_URL` | PostgreSQL connection string (Compose: port 5434) |
| | `REDIS_URL` | Optional. Enables the Redis modules and shared rate-limit counters |
| | `JWT_SECRET`, `COOKIE_SECRET` | Local defaults only. Use long random values on any host |
| | `STORE_CORS`, `ADMIN_CORS`, `AUTH_CORS` | Allowed origins |
| | `PORT`, `MEDUSA_BACKEND_URL` | Backend port (9100) and public URL |
| | `RATE_LIMIT_*` | Optional overrides for rate limits and lockout |
| | `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_API_BASE` | Optional PayPal **sandbox** app. Leave empty to disable PayPal |
| `storefront/.env.local` (from `.env.example`) | `MEDUSA_BACKEND_URL` | Backend URL |
| | `NEXT_PUBLIC_PAYPAL_CLIENT_ID` | Optional PayPal sandbox client id (public by design) |
| | `DEMO_MODE` | `true` lists the seeded demo logins on the sign-in pages. Local only |
| `infra/.env` (from `.env.example`) | `NEXAMART_*_PORT` | Optional host-port overrides for Docker Compose |
| `backend/.env.test` | `DB_*` | Throwaway database for the HTTP integration tests |

## Testing

| Command | Where | What it covers |
|---|---|---|
| `npm run test:unit` | `backend/` | Pricing and reconciliation, vendor grouping, adapter routing and safe retry, stock rules, checkout rules, GSTIN, taxonomy, moderation rules, rate limiting, COD and PayPal providers, search query building, seed determinism |
| `npm run test:integration:http` | `backend/` | Full HTTP flows on a throwaway database: checkout split, vendor portal, onboarding, security regressions, India market, business verification, catalog, seed, storefront APIs (needs PostgreSQL, 15–20 min) |
| `npm run typecheck` | `backend/` | Server and admin TypeScript |
| `npm test` | `storefront/` | URL, cookie, validation, tracking, money and product helpers |
| `npm run typecheck` | `storefront/` | Storefront TypeScript |
| `npm run build` | `backend/`, `storefront/` | Production builds |
| `npm run demo`, `npm run storefront` | `e2e/` | Playwright end-to-end journeys against a running stack |
| `openspec validate --specs` | root | Validates the current capability specs |

**Latest local results** (this snapshot, Node 24, Windows):

| Check | Result |
|---|---|
| Backend unit tests | 16 suites, 126 tests passed |
| Backend type check (server + admin) | Passed |
| Storefront unit tests | 42 tests passed |
| Storefront type check | Passed |
| Backend production build (`medusa build`, server + admin) | Passed |
| Storefront production build (Next.js 16.4.6) | Passed |
| `npm audit --omit=dev` (storefront) | 0 vulnerabilities |
| OpenSpec specs | 18 of 18 valid; the active change `build-customer-storefront` is valid |
| HTTP integration and Playwright suites | Not re-run for this snapshot (they need a running database and full stack) |

GitHub Actions runs the unit tests, type checks, builds and OpenSpec validation on every push and pull request
([`.github/workflows/ci.yml`](.github/workflows/ci.yml)).

## OpenSpec workflow

Behaviour changes are specified before they're built, using [OpenSpec](https://github.com/Fission-AI/OpenSpec)'s
`spec-driven` schema. Details: [openspec/README.md](openspec/README.md).

1. **Explore:** investigate the problem and the code, with no code changes.
2. **Propose:** `proposal.md` (why and what), delta `specs/` (requirements with scenarios), `design.md`
   (technical decisions) and `tasks.md` (implementation steps).
3. **Validate:** `openspec validate <change> --strict`.
4. **Implement:** work through `tasks.md`, ticking each task.
5. **Verify:** check the implementation against the specs and run the quality checks.
6. **Archive:** merge the deltas into `openspec/specs/` and move the change to `openspec/changes/archive/`.

`openspec/specs/` holds 18 capability specs. Each one ends with **Evidence** (the tests that cover it) and
**Known Gaps** (what isn't implemented). Five changes are archived, one is in progress, and later phases exist as
proposals. Their specs are written when each phase starts.

## Roadmap

| Phase | Focus | Status |
|---|---|---|
| 2 | Customer storefront: search, discovery, reviews, wishlist, account | In progress |
| 3 | Checkout redesign, vendor fulfilment and shipping, returns and refunds, Razorpay | Planned |
| 4 | Separate vendor portal app: team members, password reset, notifications, image upload | Planned |
| 5 | Commission rules per category and vendor, simulated payout runs | Planned |
| 6 | Admin operations dashboard, staff roles, audit log, analytics | Planned |
| 7 | Production hardening: release pipeline, OpenAPI description, observability, backups | Planned |
| Later | RAG chatbot integration (an existing separate implementation) | Deferred |

Details and exit criteria: [docs/ROADMAP.md](docs/ROADMAP.md).

## Security

Implemented controls (details and remaining gaps in [docs/SECURITY.md](docs/SECURITY.md)):

- **Authentication:** Medusa auth with separate actor types for customers, vendors and admins; HTTP-only,
  `SameSite=Lax` session cookies (`Secure` in production builds).
- **Authorization and isolation:** vendor routes are scoped to the authenticated vendor; other vendors' records
  answer 404. Shopper responses never contain commission, payout or fee data (covered by a recursive response scan
  in the tests).
- **Payments decided on the server:** prices come only from Medusa; invoice is allowed only for verified businesses
  in the Business channel; PayPal captures are verified with PayPal's API and bound to the cart; the PayPal provider
  refuses non-sandbox URLs.
- **Rate limiting and lockout** on sign-in, registration, password reset and checkout.
- **Input validation:** Zod schemas on every custom route body.
- **Secrets:** no secrets in the repository; templates contain placeholders only. Demo passwords are seeded only into
  local databases, and seeding any other database generates random passwords.

Open items include admin staff roles (Phase 6), email verification and password reset (Phases 2 and 4), and
proxy-aware rate-limit keys for hosted deployments. NexaMart has not had an external security audit.

## Known limitations

- Not production-ready. Vendor integrations are mocks, and payments are cash on delivery, invoice or PayPal sandbox.
- GST is simulated (no CGST/SGST split, no e-invoicing). GSTINs are validated for format and checksum, not against
  the GST portal.
- Vendor routing runs inside the checkout request. Production would run it as a durable background job.
- No fulfilment, shipping, returns, refunds or payout runs yet (Phases 3 and 5).
- One login per vendor; no vendor team members or staff roles yet.
- Admin users see all data (Medusa's built-in RBAC is an Enterprise feature; custom staff roles are planned).
- The hosted demo runs an earlier build on free-tier hosting.

## Documentation

See the [documentation index](docs/README.md) for architecture, features, local development, deployment,
security, roadmap, API and database design, and the decision records.

## License

No license has been chosen yet, so all rights are reserved by default. The code is published for portfolio review.
Third-party dependencies, including MedusaJS (MIT) and Next.js (MIT), keep their own licenses.
