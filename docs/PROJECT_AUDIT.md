# Project audit: Medusa Marketplace PoC

Date: 2026-11-04 (revision 2 notes added 2026-11-05: the RAG chatbot is deferred, and §10 reflects the approved plan) · Scope: the whole repository at commit `0ca4c1f` plus the uncommitted working tree
(product detail page, error handling, OpenSpec setup). Nothing was changed during the audit.

This is the starting point for turning the PoC into **NexaMart** (working name). It records what exists,
what works and what would block a production marketplace. No secrets are reproduced here: environment
files were inspected for variable *names* only.

---

## 1. Existing architecture

### 1.1 Repository layout

| Folder | What it is | Stack |
|---|---|---|
| `backend/` | Medusa application (API + Medusa Admin at `/app`) | Medusa **2.22.1** (latest is 2.22.2), Node 24 locally, port **9100** |
| `storefront/` | Buyer shop (`src/app/(shop)`) and vendor portal (`src/app/vendor`) in one Next.js app | Next.js **16.4.3**, React **19.3.1**, `@medusajs/js-sdk` 2.22.1, plain CSS, port **8000** |
| `postgres/` | Project-local PostgreSQL 17 from the `@embedded-postgres/windows-x64` npm package (no Docker) | port **5433** |
| `e2e/` | Playwright demo script; drives the UI and writes `demo/screenshots/*` | Playwright 1.64.1, MS Edge channel |
| `openspec/` | Spec-driven development: 9 capability specs, 2 archived changes, `config.yaml` rules | OpenSpec 1.15.0 |
| root | `README.md`, `DEPLOY-RENDER.md`, `render.yaml`, `CLAUDE.md` | |

There is no workspace tool: each folder has its own `package.json` and lockfile.

### 1.2 Runtime picture

```
Buyer / Vendor browser ──▶ Next.js storefront :8000 (Server Components + server actions; tokens in HTTP-only cookies)
                                   │  @medusajs/js-sdk, publishable key per sales channel
                                   ▼
                         Medusa backend :9100 ──────────▶ PostgreSQL 17 :5433 (single database)
                           ├─ /store/*            (native + /store/marketplace/*)
                           ├─ /vendors/*          (custom actor type "vendor")
                           ├─ /admin/*            (native + /admin/marketplace/*), Medusa Admin at /app
                           └─ /marketplace/storefront-config (public bootstrap)
                         In-memory event bus, cache, locking and workflow engine (no Redis)
```

### 1.3 Backend inventory

**Configuration (`backend/medusa-config.ts`)**
- Modules: `./src/modules/marketplace`, `./src/modules/mock-vendor`, and the payment module with the custom PayPal provider (`pp_paypal_paypal`); the system provider (`pp_system_default`) backs "Pay by invoice".
- TLS is switched on when `DATABASE_URL` contains `sslmode=require` (for Neon).
- No Redis modules, no file, notification, search, tax or fulfillment provider configured beyond Medusa defaults.

**Custom modules and models**

| Module | Models | Notes |
|---|---|---|
| `marketplace` | `vendor`, `vendor_offer`, `marketplace_order`, `vendor_suborder`, `vendor_suborder_item`, `vendor_submission`, `tenant_config` | 2 migrations + snapshot |
| `mock-vendor` | `mock_vendor_order` | Simulates an external vendor system; 1 migration |
| `paypal` (payment provider) | — | Sandbox-only; refuses non-sandbox API URLs |

**Module link:** `product_variant` ↔ `vendor_offer` (1:1). Table `product_product_variant_marketplace_vendor_offer`.

**Workflows (`src/workflows/marketplace/`)**: `route-order-to-vendors`, `retry-vendor-suborder`, `vendor-decide-suborder`,
`create-vendor-account`, `create-vendor-products`, `review-vendor`, `vendor-catalog`, plus helpers (`inventory`, `catalog-context`, `utils`).

**Pure rules (framework-free, unit-tested):** `pricing.ts` (markup and fee allocation in integer cents), `routing/group-by-vendor.ts`,
`routing/routing-status.ts`, `routing/stock-check.ts`, `routing/submit-to-vendor.ts`.

**Vendor adapters:** `VendorAdapter` contract, registry keyed by `vendor.adapter_type`, three mock API adapters, and a vendor-portal adapter.

**API routes (custom)**

| Area | Method + path | Auth |
|---|---|---|
| Bootstrap | `GET /marketplace/storefront-config` | public (returns publishable keys, region, tenant branding) |
| Store | `GET /store/marketplace/offers` | public (publishable key not required by the route) |
| | `GET /store/marketplace/carts/:id/allocation` | customer, owner-only (404 otherwise) |
| | `POST /store/marketplace/checkout` | customer, owner-only |
| | `GET /store/marketplace/orders`, `GET /store/marketplace/orders/:id` | customer, owner-only |
| Vendor | `POST /vendors` | vendor registration token |
| | `GET /vendors/me`, `GET/POST /vendors/me/products`, `POST /vendors/me/products/:offer_id` | vendor |
| | `GET /vendors/me/suborders`, `POST /vendors/me/suborders/:id/decision` | vendor, own suborders only |
| Admin | `GET /admin/marketplace/vendors`, `POST /admin/marketplace/vendors/:id`, `POST …/:id/review` | admin user |
| | `GET /admin/marketplace/orders`, `GET …/orders/:order_id`, `POST …/suborders/:id/retry` | admin user |
| | `GET /admin/marketplace/mock-vendor-orders`, `GET /admin/marketplace/tenants` | admin user |

Validation: zod bodies registered in `src/api/middlewares.ts`. Routes are thin and call workflows or `query.graph`.

**Admin extension (`src/admin/`)**: one "Marketplace" UI route (vendor applications, vendor registry with simulation modes, parent orders,
suborders, submission audit log, "Retry safely", storefront brand) and one widget on the native order page (vendor suborders).

**Seed scripts**: `seed.ts` → `seed-marketplace.ts` (3 active vendors + 1 pending application, 11 products of which 2 multi-variant,
stock levels, 2 sales channels with publishable keys, 1 USD region, tenant brand "Meridian Marketplace", 3 buyers, vendor logins),
`seed-variant-products.ts` (idempotent top-up), `enable-paypal.ts`, shared builder `demo-catalog.ts`. The seed skips itself when vendors exist.

### 1.4 Storefront inventory

| Route | Purpose |
|---|---|
| `/` | Unified catalog (first 100 products of the active channel), vendor filter, "From" price for multi-variant products |
| `/products/[handle]` | Product detail: variants, price, supplier, stock label, quantity cap, not-found and loading states |
| `/cart` | Lines with variant labels, quantity steppers, unroutable-line notice, two-step checkout (address → PayPal or invoice) |
| `/orders`, `/orders/[id]` | Order history (50), order page with one package per supplier, auto-refresh while pending |
| `/login`, `/register` | Customer auth (Medusa `emailpass`) |
| `/vendor`, `/vendor/register`, `/vendor/orders`, `/vendor/products`, `/vendor/products/upload` | Vendor portal: login, sign-up, order inbox (accept/reject), product list/edit, CSV upload |

Patterns: async Server Components via `getContext()`/`getSdk()` (`src/lib/medusa.ts`), mutations as server actions
(`src/app/actions.ts`, `src/app/vendor/actions.ts`), tokens and cart ids in HTTP-only cookies, `error.tsx`/`not-found.tsx`/`loading.tsx`
boundaries, B2B/B2C channel switch through publishable keys, toasts, skeletons. Styling is a single `globals.css`.

### 1.5 Authentication

| Actor | Mechanism | Notes |
|---|---|---|
| Customer | Medusa `emailpass`, actor `customer`, JWT in `mp_token` cookie | No email verification, password reset or lockout |
| Vendor | Medusa `emailpass`, custom actor `vendor`, `app_metadata.vendor_id`, JWT in `mp_vendor_token` | One login per vendor company; no team members or roles |
| Admin | Medusa user (`/admin/*`, cookie session in memory) | Every admin user sees everything; no roles |

### 1.6 Sales channels, catalog, payments

- Two sales channels (`business`, `consumer`) with one publishable key each; Medusa enforces visibility. Consumer sees 5 of 11 products.
- One region in **USD**, no tax rates, one free shipping option. Products have no images, categories, collections or brands.
- Payments: PayPal **sandbox** captured in the browser and checked by the backend provider; "Pay by invoice" via the system provider.

### 1.7 Deployment configuration

- `render.yaml` + `DEPLOY-RENDER.md`: backend on Render **free** plan (Singapore), Neon Postgres (direct connection, `sslmode=require`),
  migrations run inside the build command, `/health` check, secrets as `sync: false`, `JWT_SECRET`/`COOKIE_SECRET` generated by Render.
- Storefront is meant for Vercel, but no Vercel configuration exists in the repo yet.
- No Redis, no worker process, no monitoring, no backup procedure beyond Neon's defaults.

### 1.8 Environment variables (names only)

| File | Variables |
|---|---|
| `backend/.env.template` | `PORT`, `MEDUSA_BACKEND_URL`, `STORE_CORS`, `ADMIN_CORS`, `AUTH_CORS`, `JWT_SECRET`, `COOKIE_SECRET`, `DATABASE_URL`, `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_API_BASE` |
| `storefront/.env.example` | `MEDUSA_BACKEND_URL`, `NEXT_PUBLIC_PAYPAL_CLIENT_ID` |
| `backend/.env.test` (tracked) | `DB_HOST`, `DB_PORT`, `DB_USERNAME`, `DB_PASSWORD`, `PORT` for the throwaway integration-test database |

Real values live in the git-ignored `backend/.env` and `storefront/.env.local`; they were not read for this report.

### 1.9 OpenSpec

- Capabilities: `storefront-channels` (4 requirements), `catalog` (15), `cart` (7), `buyer-accounts` (5), `checkout` (6), `buyer-orders` (7),
  `vendor-order-routing` (6), `vendor-portal` (5), `vendor-onboarding` (4). Each spec ends with **Evidence** and **Known Gaps**.
- Archived changes: `2026-11-03-improve-storefront-error-handling`, `2026-11-03-add-product-detail-page`. No active changes.
- `openspec/config.yaml` encodes the PoC's constraints (USD, plain CSS, no Tailwind, one region). Several of these conflict with the
  NexaMart brief and must be revised once the plan is approved (see §10).

### 1.10 Tests and quality gates

| Gate | What exists |
|---|---|
| Backend unit (`npm run test:unit`, no DB) | 28 tests: pricing, vendor grouping, adapter routing and safe retry, vendor portal rules, PayPal provider |
| Backend HTTP integration (`npm run test:integration:http`) | 10 checkout/routing/portal/onboarding/variant tests + health; boots a second app on 9111; 15–20 min |
| Storefront (`npm test`) | 22 `node:test` tests for `src/lib/product.ts` |
| Type checks | `npm run typecheck` in backend (server + admin) and storefront |
| E2E | `e2e/demo.spec.ts` — a demo script that mutates data, not a regression suite |
| Not present | Linter, formatter, component tests, CI pipeline, coverage, load tests |

---

## 2. Implemented features (verified in code and tests)

- Unified multi-vendor catalog with vendor attribution; product detail page with variant selection and stock labels.
- B2B/B2C channel switch through Medusa sales channels and publishable keys.
- Customer registration, sign-in, sign-out; owner-only carts and orders (404 for others).
- Mixed-vendor cart priced by Medusa; unroutable-line detection before checkout.
- Checkout: one **native Medusa order** (parent) → one `vendor_suborder` per vendor with price/fee snapshots; reconciliation in integer cents.
- Vendor routing through an adapter registry; idempotency keys, safe retry, `needs_review` for unknown outcomes.
- Vendor portal: self-registration, pending review, product add/edit, CSV upload (≤200 rows), accept/reject against Medusa inventory.
- Admin: vendor applications (approve/reject), vendor registry, parent orders and suborders, retry, audit log, order-page widget.
- PayPal sandbox checkout with server-side amount/currency check; invoice payment; refunds to PayPal when the secret is configured.
- Error, not-found and loading states across the shop.

## 3. Partially implemented features

| Feature | What exists | What is missing |
|---|---|---|
| Commission | One `commission_rate` per vendor applied to a vendor *reference price*; buyer price = reference × 1.10 | Category/global rules, fixed fees, rule history, commission on selling price, reversal on refund |
| Payouts | Per-line `vendor_payout` snapshot | Ledger, payout runs, statuses, statements, holds |
| Inventory | Medusa stock levels, reservations at checkout, deduction on vendor accept | Per-vendor stock locations, low-stock alerts, reservation re-creation after a failed accept |
| Vendor onboarding | Form + admin review | KYC documents, business verification, contract acceptance, payout account, notifications |
| Product approval | Vendor products are drafts until the *vendor* is approved | Per-product approval after the vendor is live, rejection reasons, change requests |
| Vendor order handling | Accept / reject | Fulfilment, shipment, tracking, cancellation, SLA/expiry |
| Admin analytics | Lists of orders and suborders | KPIs, charts, trends, top vendors/products |
| Multi-tenancy | `tenant_config` branding record | Tenant selection, isolation (deliberately removed) |

## 4. Missing features (against the NexaMart brief)

- **Storefront:** homepage merchandising, categories, brands, search with suggestions, filters, sorting, pagination, image gallery,
  specifications, reviews and ratings, Q&A, related and recently viewed products, wishlist, vendor storefront pages, coupons,
  shipping estimation, address book, password recovery, profile, order tracking, returns, notifications, newsletter.
- **Admin:** dashboard KPIs, commission management, payout management, returns/refunds queue, review moderation, support tickets,
  audit-log UI beyond vendor submissions, roles and permissions, AI knowledge-base management, platform settings.
- **Vendor portal:** dashboard and analytics, variants/images/categories in product forms, inventory per location, fulfilment and
  shipping, reviews, earnings, payouts, profile and verification, team members, support, notifications.
- **Platform:** India region with INR and GST, real-looking catalog with images, notifications (email), background jobs, Redis,
  file storage, rate limiting, AI/RAG service, analytics event capture, realistic seed data at scale.

## 5. Technical debt

1. **Node engine range is stale.** `backend/package.json` says `node >= 20`, but Medusa 2.22.0+ requires Node ≥ 22.22.0. Local use is on 24, so nothing is broken today.
2. **Patch upgrade pending:** 2.22.2 makes `BigNumber`/`MathBN` throw on invalid input (previously `NaN`); the pricing code should be checked before upgrading.
3. **Routing runs synchronously** inside `POST /store/marketplace/checkout`; a slow adapter blocks the shopper's request. Production needs an `order.placed` subscriber or a durable workflow.
4. **Pricing model is a markup on a vendor reference price** (`buyer = ref × 1.10`). Real marketplaces charge commission on the selling price. Changing it touches checkout, routing, the order view, tests and seed data.
5. **`GET /store/marketplace/offers` loads every active offer** with no pagination or channel filter; it will not scale to 250+ products and leaks other channels' variant ids (recorded in catalog Known Gaps).
6. **The catalog page lists the first 100 products** with no pagination, search or categories.
7. **Infrastructure is in-memory** (event bus, workflow engine, cache, locking, admin sessions). Fine locally; unsafe with more than one instance.
8. **Single Next.js app** hosts both buyer shop and vendor portal; they share cookies' origin and bundle.
9. **Plain CSS in one file** (`globals.css`); no component library or design tokens. The brief asks for Tailwind + shadcn/ui.
10. **`openspec/config.yaml` encodes PoC constraints** (USD, plain CSS, "no Tailwind", one region) that the NexaMart direction contradicts.
11. **No CI, linter or formatter**; the HTTP integration suite takes 15–20 minutes and is run manually.
12. **The embedded PostgreSQL has no pgvector.** Its bundle includes `pg_trgm`, `unaccent` and `pgcrypto`, but no `vector` extension, which matters only if a future chatbot needs vectors in this server (deferred; see RAG_ARCHITECTURE.md §6). Docker is installed (29.9.2, Compose v5.6.1) for the approved Compose infrastructure.
13. **`vendor_suborder.order_id` is plain text**, not a module link, so `query.graph` cannot traverse from an order to its suborders.
14. Commission rate is a `float` column; money-related rates are safer as integer basis points or a decimal string.

## 6. Security issues

Ordered by severity for a public deployment. None is exploitable while the app runs only on localhost with demo data.

| # | Issue | Evidence | Severity (public) | Fix direction |
|---|---|---|---|---|
| S1 | **PayPal capture is trusted from the browser when `PAYPAL_CLIENT_SECRET` is unset.** A crafted checkout body with `paypal_status: "COMPLETED"` and the right amount creates a "captured" order without payment. `render.yaml` makes the secret optional. | `modules/paypal/service.ts` `loadCapture()`; `store/marketplace/validators.ts` | **Critical** | Refuse PayPal unless the secret is configured; create/capture orders server-side; webhooks |
| S2 | **Invoice payment is accepted from any channel.** The Business-only rule is enforced only in the UI, so a consumer can place unpaid orders through the API. | `checkout/route.ts` (no channel check); checkout spec Known Gaps | High | Enforce payment methods per channel/customer group on the server |
| S3 | **Shoppers receive internal economics.** The buyer order view and cart allocation responses include `reference_price`, `commission_rate`, `vendor_payout`, `marketplace_fee`. | buyer-orders and cart Known Gaps | Medium | Separate buyer and internal response shapes |
| S4 | **No rate limiting or lockout** on `/auth/*` sign-in, registration or password endpoints, or on checkout. | buyer-accounts Known Gaps; Medusa has no built-in rate limiter | High | Rate-limit middleware backed by Redis; lockout after repeated failures |
| S5 | **Demo credentials are public** (README, `/login` demo list in `src/lib/demo-buyers.ts`). | README §3 | High if deployed with seed data | Disable the demo list and seed passwords outside local mode |
| S6 | **Admin users are all-powerful.** Medusa's native RBAC is an Enterprise-licensed feature, so the open-source build has no roles. | Medusa `ENTERPRISE-LICENSE.md` | Medium | Own role/policy middleware for marketplace staff |
| S7 | **Offers endpoint is public and unscoped** (vendor ids, codes, SKUs and variant ids of every channel). | `store/marketplace/offers/route.ts` | Low | Scope by publishable key's channel; return only what the shop needs |
| S8 | Vendor product edits are not blocked for `rejected`/`suspended` vendors; concurrent accept/reject on one suborder is not locked. | vendor-portal Known Gaps | Medium | Status guard + `acquireLockStep` |
| S9 | No email verification or password reset for customers or vendors; one shared vendor login. | buyer-accounts, vendor-portal Known Gaps | Medium | Medusa `auth.password_reset` event + notification module; vendor members |
| S10 | In-memory admin sessions: restart logs admins out; multi-instance deployments break sessions. | `DEPLOY-RENDER.md` | Low | Redis session store (`projectConfig.redisUrl`) |
| S11 | No audit log for admin actions beyond vendor submissions. | — | Medium | Append-only `audit_event` table written by workflows |

**Strengths to keep:** zod validation on every custom body; ownership checks that answer 404; prices only from Medusa; HTTP-only cookies;
no secrets in client components (`NEXT_PUBLIC_PAYPAL_CLIENT_ID` is the only public variable); sandbox-only PayPal guard; no secret
fallbacks in production config; unique constraints for idempotency.

## 7. Database design assessment

**Good:**
- Marketplace data extends native models through a custom module and a module link instead of duplicating products, orders or customers.
- Money columns are `bigNumber`, and suborder items snapshot price, reference price, commission rate, payout and fee at checkout.
- Idempotency is enforced by unique indexes: `vendor_suborder(order_id, vendor_id)`, `vendor_suborder.idempotency_key`, `mock_vendor_order(vendor_id, idempotency_key)`.
- Migrations only add tables and columns; `DEPLOY-RENDER.md` relies on that for zero-downtime deploys.

**Limits for the next stage:**
- `vendor_offer` is 1:1 with a variant, so one product cannot have offers from several vendors. That is acceptable for the MVP
  (seller-owned products, see the benchmark) but rules out a buy-box later without a migration.
- No entities for categories-per-vendor commission, brands, reviews, Q&A, wishlists, returns per vendor, ledger, payouts, tickets,
  notifications, audit events, roles, AI documents or embeddings.
- Vendor suborder status (`pending/accepted/rejected/needs_review`) has no fulfilment, shipping, delivery, cancellation or return states.
- `marketplace_order` and `vendor_suborder` reference orders by text id; a module link to `order` would make them queryable with `query.graph`.
- One region and one currency are assumed in code (`regions[0]`, USD formatting).

## 8. Frontend design assessment

**Good:** server-rendered pages, server actions, no secrets in the browser, optimistic add-to-cart with rollback, skeletons, toasts,
error boundaries, accessible radio groups for variants, phone layout, stable `data-testid` hooks.

**Gaps:**
- Visually a clean demo, not a commercial marketplace: no design system, no imagery, no navigation by category, no merchandising.
- A single global stylesheet. There is no component library, no tokens and no dark mode.
- The vendor portal has five pages and no dashboard, tables, filters or pagination.
- Admin pages use `@medusajs/ui` inside Medusa Admin; that is the right base, but there is one page for all marketplace operations.
- No component, form or accessibility tests.

## 9. Deployment readiness

| Area | State | Ready for production? |
|---|---|---|
| Backend hosting | Render free blueprint (512 MB, sleeps after 15 min) | Demo only |
| Database | Neon direct connection, TLS; migrations in build step | Workable; needs a backup and branching policy |
| Redis / worker | None | **No** — required for multi-instance, sessions, events, locks, jobs |
| Storefront | Vercel intended, not configured | Not yet |
| Secrets | `sync: false` in Render; generated JWT/cookie secrets | Good pattern; PayPal secret must become mandatory |
| Observability | Logs only | **No** — needs error tracking, metrics, alerts |
| Email | None | **No** |
| File storage | None (no images) | **No** — needs S3-compatible storage |
| AI service | None (deferred by decision) | Not required |

## 10. Recommended improvements (summary)

The detailed plan is in [PROPOSED_ARCHITECTURE.md](PROPOSED_ARCHITECTURE.md) and [FEATURE_ROADMAP.md](FEATURE_ROADMAP.md). In short:

1. **Fix S1–S5 first.** They are small and protect everything built afterwards.
2. **Local infrastructure via Docker Compose:** PostgreSQL 17, Redis and Mailpit. Keep the embedded Postgres as a fallback during the transition.
3. **Upgrade to Medusa 2.22.2**, set `engines.node >= 22.22`, and enable the Redis event bus, workflow engine, caching and locking modules locally.
4. **Keep the parent order + vendor suborder design,** and drive fulfilment, shipments, returns and refunds through Medusa's native order workflows, restricted to each vendor's lines.
5. **Replace the markup model with commission rules** (global → category → vendor → vendor+category, percentage and/or fixed), snapshotted per line, plus a ledger and simulated payouts.
6. **India region:** INR, tax-inclusive pricing, a custom GST tax provider, COD, pincode serviceability.
7. **Design system:** Tailwind CSS + shadcn/ui shared by the storefront and a separate vendor portal app on port 8001. Medusa Admin extensions stay the admin surface.
8. **AI chatbot deferred.** Keep a documented integration boundary: stable APIs, user-scoped tokens, content API and change events ([RAG_ARCHITECTURE.md](RAG_ARCHITECTURE.md)).
9. **Seed v2:** a deterministic, idempotent generator for the NexaMart dataset.
10. **Revise `openspec/config.yaml` and the capability list** once the architecture is approved.
