# Architecture

This page describes the system as it is built today. The target design, with decision records, is in
[PROPOSED_ARCHITECTURE.md](PROPOSED_ARCHITECTURE.md).

## 1. System context

```mermaid
flowchart TB
  Shopper["Shopper (Consumer or Business)"] --> SF
  Vendor["Vendor"] --> VP
  Staff["Marketplace staff"] --> Admin

  subgraph Next["storefront/ · Next.js 16 · :8000"]
    SF["Shop (App Router, server actions)"]
    VP["Vendor portal (/vendor)"]
  end

  subgraph Medusa["backend/ · Medusa 2.22.1 · :9100"]
    Admin["Medusa Admin (/app) + custom routes and widget"]
    API["HTTP API: /store, /store/marketplace, /vendors, /admin/marketplace"]
    WF["Workflows"]
    MOD["Custom modules + module links"]
    CORE["Medusa core modules"]
  end

  SF -->|"publishable key, customer JWT"| API
  VP -->|"vendor JWT"| API
  Admin --> API
  API --> WF --> MOD & CORE
  WF --> AD["Vendor adapters (mock APIs, vendor portal)"]
  MOD & CORE --> PG[("PostgreSQL 17")]
  WF -.->|"optional"| R[("Redis 7.4")]
  CORE -.->|"PayPal sandbox only"| PP["PayPal API"]
```

| Component | Location | Role |
|---|---|---|
| Medusa backend | `backend/` | API, workflows, admin dashboard, custom modules |
| Storefront | `storefront/src/app/(shop)` | Shopper UI, API-driven through `@medusajs/js-sdk` and server actions |
| Vendor portal | `storefront/src/app/vendor` | Vendor sign-up, catalog, order inbox (same Next.js app for now) |
| Admin extensions | `backend/src/admin` | Marketplace, Approvals and Catalog pages; order suborders widget |
| PostgreSQL 17 | `infra/docker-compose.yml` or `postgres/` | Single database for Medusa core and custom modules |
| Redis 7.4 | `infra/docker-compose.yml` | Event bus, workflow engine, locking, cache, admin sessions, rate-limit counters |
| Mailpit | `infra/docker-compose.yml` | Local email catcher, reserved for notifications (planned) |

## 2. Native Medusa vs custom

**Native Medusa:** products and variants, pricing, sales channels and publishable keys, regions and tax regions, carts,
orders, inventory (stock levels and reservations), stock locations, customers and customer groups, auth, the payment
module, the File module and the admin dashboard.

**Custom modules** (`backend/src/modules`):

| Module | Responsibility |
|---|---|
| `marketplace` | Vendors, vendor offers, parent-order extension, vendor suborders and item snapshots, submission audit log, business verifications, storefront brand (`tenant_config`), adapter registry |
| `catalog-ext` | Brands, category metadata (GST slab, HSN), attribute definitions, moderation records, generated images |
| `catalog-search` | Product search read model: weighted full-text document, trigram typo correction, facets (Phase 2) |
| `engagement` | Reviews and wishlist items (Phase 2) |
| `cod` | Cash on delivery payment provider |
| `paypal` | PayPal sandbox payment provider with server-side capture verification |
| `mock-vendor` | Simulated vendor-side order intake for the mock API vendors |

**Module links** (`backend/src/links`): product ↔ vendor, product ↔ brand, product variant ↔ vendor offer,
vendor ↔ stock location.

**Workflows** (`backend/src/workflows/marketplace`): order routing, safe retry, vendor decisions, vendor account
creation, vendor product creation and catalog edits, vendor review, product moderation, business verification,
catalog taxonomy, vendor stock locations, product images.

## 3. Checkout and vendor routing

```mermaid
sequenceDiagram
  participant S as Storefront
  participant C as POST /store/marketplace/checkout
  participant M as Medusa core
  participant R as routeOrderToVendors
  participant A as Vendor adapter

  S->>C: cart_id, payment method
  C->>C: validate lines (active offer, active vendor), channel rules, payment rules
  C->>M: shipping method + payment session (COD, invoice or PayPal)
  C->>M: completeCartWorkflow → native order (parent), stock reserved per line
  C->>R: route the order
  R->>R: group lines by vendor, snapshot price, commission, payout
  loop each vendor
    R->>A: submit with idempotency key <order_id>:<vendor_code>
    A-->>R: accepted / rejected / pending (portal) / unknown (needs_review)
  end
  R-->>S: parent status + one package per vendor
```

- The parent order is Medusa's native order. Marketplace data lives in an extension record and suborders.
- Unique constraints back the idempotency: one suborder per (order, vendor), unique idempotency keys, and one
  vendor-side record per (vendor, key). Re-running the split is a no-op.
- Unknown outcomes are never resubmitted automatically. An admin's "retry safely" first asks the vendor whether it
  already has the order.
- Routing currently runs inside the checkout request so the confirmation page can show statuses at once. A durable
  background job triggered by `order.placed` is the production design.

## 4. Authorization model

| Actor | Auth | Scope |
|---|---|---|
| Anonymous shopper | Publishable API key | Browse the key's sales channel only |
| Customer | Medusa `emailpass`, actor type `customer`, HTTP-only session cookie holding the JWT | Own carts, orders, addresses, reviews, wishlist |
| Vendor | Medusa `emailpass`, custom actor type `vendor`, bound by `app_metadata.vendor_id` | Own products, offers, stock and suborders only |
| Admin | Medusa Admin | Everything (staff roles are planned for Phase 6) |

Custom vendor and store routes are registered in `backend/src/api/middlewares.ts` with authentication, Zod body
validation and rate limiting.

## 5. Data model highlights

- **Vendor:** status (`onboarding`, `active`, `rejected`, `suspended`), `adapter_type`, commission rate, own stock
  location.
- **Vendor offer:** links a variant to its vendor with the vendor SKU and the commission base price.
- **Vendor suborder and items:** status, vendor order id, and per-line snapshots of unit price, commission rate,
  payout and fee in integer minor units, so payouts plus fees always equal the buyer total.
- **Vendor submission:** append-only log of every attempt and decision, including the vendor-specific payload.
- **Moderation record:** `pending`, `approved` or `rejected` per vendor product.
- **Business verification:** legal name, GSTIN, state and review status.

The full planned model, including modules not yet built (finance, support, platform, serviceability), is in
[DATABASE_DESIGN.md](DATABASE_DESIGN.md).

## 6. Configuration

`backend/medusa-config.ts` switches on the Redis event bus, workflow engine, locking and caching providers when
`REDIS_URL` is set, and turns on TLS when `DATABASE_URL` includes `sslmode=require`. `MEDUSA_WORKER_MODE` and
`DISABLE_MEDUSA_ADMIN` support a split server/worker deployment.
