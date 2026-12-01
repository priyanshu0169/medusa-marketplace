# Proposed architecture: NexaMart

Date: 2026-11-04 · Status: **approved with conditions** (revision 2). Decision status is in §4.
Inputs: [PROJECT_AUDIT.md](PROJECT_AUDIT.md), [MARKETPLACE_BENCHMARK.md](MARKETPLACE_BENCHMARK.md).

> The diagrams in this document were drafted with AI assistance. Review them carefully before relying on them.

**Revision 2 changes:**
- The RAG chatbot is **deferred**. You will integrate an existing chatbot later through the boundary in [RAG_ARCHITECTURE.md](RAG_ARCHITECTURE.md).
- There is no AI service, no LLM or embedding dependency, and no pgvector in the current scope.
- PayPal is dropped for the India marketplace.
- D1 is approved only after a technical proof.

---

## 1. Principles

1. **Extend, don't rebuild.** The PoC's parent-order split, adapters, idempotency, vendor actor and ownership checks keep working throughout.
2. **Medusa first.** Use native modules and core workflows (products, pricing, promotions, carts, orders, returns, payments,
   fulfilment, inventory, tax, notifications, files, search). Custom modules hold only marketplace concepts.
3. **One authority for access control: the Medusa backend.** Every frontend, and later any external integration, goes through backend
   routes that authenticate the actor and scope the data. No route trusts a role, price or payment status sent by a client.
4. **Money is exact and append-only.** Integer minor units (paise) in calculations; snapshots at checkout; a ledger for everything after.
5. **Integration-ready, not AI-built.** APIs have stable, documented contracts and actor-scoped authentication, so a separately developed
   chatbot can consume them later. No AI infrastructure is built now.
6. **Local first.** Everything runs on one machine with documented commands; production is a later, explicit step.

---

## 2. Existing vs proposed

| Concern | Existing PoC | Proposed NexaMart |
|---|---|---|
| Brand / market | Meridian Marketplace, US medical supplies, USD | NexaMart, general Indian marketplace, **INR**, simulated GST |
| Medusa | 2.22.1, in-memory infra | 2.22.x; Redis event bus, workflow engine, caching and locking when `REDIS_URL` is set; separate worker in production |
| Database | Embedded PostgreSQL 17 on 5433 | Docker Compose **PostgreSQL 17** on 5434; embedded DB kept as a fallback during the transition |
| Buyer shop | Next.js 16, plain CSS, 7 pages | Next.js 16, **Tailwind CSS + shadcn/ui**, full shop on **8000** |
| Vendor portal | `/vendor` pages inside the storefront | **Separate Next.js app on 8001**, sharing the design system |
| Admin | One Medusa Admin page + widget | Medusa Admin with marketplace extensions (D6, pending review) |
| Order model | Native parent order + `vendor_suborder` (accept/reject) | Same model **if the D1 proof passes**: full suborder state machine; fulfilment, shipment, returns and refunds through native workflows scoped to a vendor's lines |
| Pricing | Buyer price = vendor reference × 1.10 | **Vendor sets the selling price**; commission rules (global/category/vendor, % and/or fixed) |
| Money after checkout | Line snapshots only | Commission lines, ledger, simulated payout runs, reversals, simulated TCS/TDS |
| Payments | PayPal sandbox (browser capture), invoice | **COD**, **Razorpay test mode** (server-side order and verification), invoice for business buyers (server-enforced). PayPal removed after the India migration |
| Search | None | Medusa Search module (PostgreSQL provider), keyword + filters (D11, to confirm) |
| Roles | None | Vendor members (owner/manager/staff) and marketplace staff roles, enforced by backend middleware |
| AI | None | **Deferred.** A documented integration boundary only (§8) |
| Email | None | Notification module; **Mailpit** locally, Resend/SendGrid later |
| Files | None | File module, local provider first (S3-compatible later) |

---

## 3. System context

```
                               ┌───────────────────────── Browser ─────────────────────────┐
                               │  Shopper            Vendor staff            Marketplace staff │
                               └────┬──────────────────────┬──────────────────────┬─────────┘
                     ┌──────────────▼─────────┐  ┌─────────▼────────────┐  ┌──────▼──────────────┐
                     │ Storefront  :8000      │  │ Vendor portal :8001  │  │ Medusa Admin /app   │
                     │ Next.js 16, shadcn/ui  │  │ Next.js 16, shadcn/ui│  │ + marketplace       │
                     │ server actions, cookies│  │ server actions       │  │   extensions        │
                     └──────────────┬─────────┘  └─────────┬────────────┘  └──────┬──────────────┘
                                    │ Store API + JWT      │ /vendors/* + JWT     │ /admin/* + session
                                    ▼                      ▼                      ▼
        ┌───────────────────────────────────────────────────────────────────────────────────────┐
        │ Medusa backend :9100 (server)            │  Medusa worker (subscribers, scheduled jobs)  │
        │  native modules · marketplace · catalog-ext · finance · engagement · support · platform│
        │  rate limiting · ownership checks · staff permission middleware · audit events         │
        └────────┬────────────────────────────────────────────┬──────────────────────────────────┘
                 ▼                                            ▼
        ┌────────────────┐   ┌───────────────────────┐   ┌──────────────────────┐
        │ Redis :6380    │   │ PostgreSQL 17 :5434   │   │ Mailpit (dev) / email │
        │ events, locks, │   │ db nexamart (Medusa)  │   │ provider (prod)       │
        │ cache, sessions│   └───────────────────────┘   └──────────────────────┘
        │ rate limits    │
        └────────────────┘
                 ┄┄┄┄┄┄┄┄┄┄ future (not built): external RAG chatbot ──▶ documented Store/Vendor/Admin APIs (see §8)
```

---

## 4. Decisions

| # | Topic | Status |
|---|---|---|
| D1 | Parent order + vendor suborders | **Approved conditionally**: technical proof first (Phase 3, step 1) |
| D2 | Vendor selling price + commission rules | **Approved** |
| D3 | India region, INR, simulated GST | **Approved** |
| D4 | Sales channels | **Pending your review** (exact wording below) |
| D5 | Tailwind + shadcn/ui, separate vendor app | **Approved** |
| D6 | Admin surface | **Pending your review** (exact wording below) |
| D7 | Custom staff roles | **Approved** |
| D8 | AI service | **Deferred** (integration boundary only) |
| D9 | Docker Compose: PostgreSQL, Redis, email capture | **Approved** (no pgvector) |
| D10 | COD + Razorpay test mode | **Approved** (no PayPal for India) |
| D11 | Search module (PostgreSQL provider) | **Pending your review** (spike at the start of Phase 2) |
| D12 | Generated demo product images | **Pending your review** (needed by Phase 1) |

### D1 Order model (approved conditionally)
- **Recommendation:** the native Medusa order stays the parent and the only commerce record (payment, tax, promotions, addresses).
  - `vendor_suborder` becomes the vendor's view, with its own state machine. Vendor actions call Medusa's native order workflows on the parent order, restricted to that vendor's line items and stock location.
- **Technical proof (gate before the order system is built).** A focused backend test suite, `backend/integration-tests/http/order-operations-proof.spec.ts`, runs on Medusa's native workflows with one order containing three vendors' lines. It must show:

  | # | Requirement | Pass criterion |
  |---|---|---|
  | P1 | Independent vendor fulfilment | Vendor A's lines are fulfilled from A's stock location while B and C stay unfulfilled; B is fulfilled later from B's location |
  | P2 | Partial shipment | A shipment with tracking covers 2 of 3 units of one line; the line shows 2 shipped and 1 pending |
  | P3 | Vendor-specific cancellation | C's lines are cancelled before fulfilment, reservations released, and A and B are unaffected |
  | P4 | Partial returns | 1 unit of one of A's lines is returned and received; inventory is restocked at A's location |
  | P5 | Partial refunds | The cancelled and returned amounts are refunded through the parent payment (COD/system provider); the totals equal the sum of the line amounts |
  | P6 | Status synchronisation | The native order's `fulfillment_status` and `payment_status` match expectations after each step, and the derived suborder statuses are consistent |

- **If any criterion fails reliably:** evaluate **separate vendor orders** (Medusa recipe, Mercur pattern). Document the trade-offs (payment collection, reservations, promotion allocation, migration of existing suborders and tests) in the proof report, and stop for your decision before building Phase 3.

### D2 Commission model (approved)
- Vendors enter the selling price, tax-inclusive in INR, and Medusa prices it.
- **Commission** = `round(line_total × percent_bps / 10 000) + fixed_amount × quantity`.
  - Resolution precedence: **vendor + category > vendor > category > global**; ties go to the newest active rule.
  - The result is snapshotted per line as a `commission_line` (rule id and version). Rules are versioned and never edited in place, and every rule change writes an audit event.
- **Dependencies of the 10% markup model, to be removed in Phase 1 (catalog) and Phase 5 (money):**

  | Area | Files |
  |---|---|
  | Pricing rules | `backend/src/modules/marketplace/pricing.ts` (`BUYER_MARKUP_RATE`, `buyerPriceFromReference`, `allocateLine`, `sumAllocations`) and its unit test `pricing.unit.spec.ts` |
  | Grouping and split | `routing/group-by-vendor.ts` (+ unit test), `workflows/marketplace/route-order-to-vendors.ts`, `workflows/marketplace/utils.ts` (offer loading with `reference_price`, `commission_rate`) |
  | Vendor catalog | `workflows/marketplace/create-vendor-products.ts`, `vendor-catalog.ts`, `create-vendor-account.ts` (default commission), `api/vendors/validators.ts`, `api/vendors/me/route.ts`, `api/vendors/me/products/[offer_id]/route.ts` |
  | Views | `api/utils/marketplace-order-view.ts`, `api/store/marketplace/carts/[id]/allocation/route.ts`, `api/admin/marketplace/vendors/route.ts` |
  | Models | `vendor.commission_rate`, `vendor_offer.reference_price`, `vendor_suborder_item.reference_price` / `commission_rate` / `vendor_payout` / `marketplace_fee` (historical rows are kept) |
  | Seed | `scripts/seed-marketplace.ts`, `scripts/demo-catalog.ts` |
  | Admin UI | `admin/routes/marketplace/page.tsx`, `admin/lib/vendor-applications.tsx` |
  | Storefront / vendor portal | `app/vendor/actions.ts`, `app/vendor/products/page.tsx`, `app/vendor/products/upload/page.tsx`, `components/csv-catalog-upload.tsx`, `lib/vendor.ts`, `public/sample-vendor-catalog.csv`, vendor orders page (illustrative payout) |
  | Tests | `marketplace-checkout.spec.ts` ($110/$90/$20, `reference_price` uploads), the unit tests above |
  | Docs and specs | README §5–§6, `vendor-order-routing`, `vendor-onboarding` and `vendor-portal` specs |

### D3 India region and INR (approved)
- One India region in INR with tax-inclusive price preferences.
- A custom **simulated** GST tax provider: CGST+SGST when the vendor's state equals the place of supply, otherwise IGST, using the category's HSN slab.
  - Every tax line and document is labelled "Simulated GST, demonstration only, not tax compliance".
- The USD dataset is retired through a controlled process, during Phase 1:
  1. A new `seed:nexamart` command creates the India data.
  2. A one-off `retire-usd-demo` script archives the old region, channels' USD prices and demo products (unpublish + `metadata.retired`) instead of deleting orders.
  3. Tests switch to their own fixtures.
  4. The README reset path documents a clean reseed.

### D4 Sales channels: pending your review
Exact text from revision 1:

> **D4 Sales channels**
> - **Recommended:** keep the channel mechanism (it is how Medusa scopes catalogs).
>   - Defaults: a `consumer` channel for the public NexaMart shop and a `business` channel for verified business buyers (GST invoice, pay by invoice).
>   - The header channel switch stays.

**Why it matters now:**
- Phase 0 enforces "invoice only in the business channel" (S2) using the existing channels.
- Phase 1 decides which products each channel carries.

### D5 Frontend stack (approved)
- Tailwind CSS + shadcn/ui in a shared `packages/ui` (npm workspaces at the root; `backend/` keeps its own lockfile).
- The storefront keeps its architecture: App Router, Server Components and server actions.
- The vendor portal moves to `vendor-portal/` on **8001** in Phase 4. Old `/vendor` links redirect.

### D6 Admin surface: pending your review
Exact text from revision 1:

> **D6 Admin surface: Medusa Admin with extensions**
> - **Recommended:** keep Medusa Admin for marketplace staff.
>   - Native pages keep handling products, orders, customers, promotions, inventory and settings.
>   - Marketplace pages are added as UI routes (dashboard, vendors, approvals, commissions, payouts, returns, reviews, tickets, audit log, roles, AI knowledge base, platform settings), plus widgets on native pages.
>   - Limitations: the layout and the existing pages can't be changed, and the sidebar won't hide entries a role can't use. The pages show a "no access" state instead.
> - **Alternative:** a separate admin app. That rebuilds a lot of Medusa Admin for little gain.

**Revision 2 note:** with the RAG deferral, the "AI knowledge base" page drops out of the list. A "Content" page for policies and FAQs takes its place (§8).

### D7 Staff roles (approved)
- `platform` module: `staff_role_assignment` and a permission map in code.
  - Roles: `super_admin`, `operations`, `catalog_moderator`, `finance`, `support`.
  - A global middleware on `/admin/marketplace/*` **denies by default**.
  - A deny-list guards sensitive native routes (`/admin/users`, `/admin/api-keys`, refunds).
- Vendor members (`owner/manager/staff`) are resolved by middleware; `vendor_id` never comes from the request.
- Medusa's Enterprise RBAC module is not enabled.

### D8 AI service (deferred)
- No AI service, LLM/embedding SDK, API keys, vector database, ingestion or chat UI is built.
- What *is* kept ready is documented in §8 and [RAG_ARCHITECTURE.md](RAG_ARCHITECTURE.md).

### D9 Local infrastructure (approved)
`infra/docker-compose.yml` with:

| Service | Port |
|---|---|
| `postgres:17` | 5434 |
| `redis:7` | 6380 |
| `mailpit` | SMTP 1025, UI 8025 |

- No pgvector and no MinIO for now.
- The embedded PostgreSQL on 5433 remains a documented fallback during the transition.
- If the future chatbot needs pgvector in the same server, switching the image to `pgvector/pgvector:pg17` is a drop-in change. That image is built on the official `postgres:17` image, so the data volume is kept.

### D10 Payments (approved)
- **COD:** a manual provider. It authorises at checkout and captures when the vendor marks the shipment delivered.
- **Razorpay test mode:**
  1. The backend creates the Razorpay order for the Medusa cart total.
  2. After checkout the backend verifies the HMAC signature (`order_id|payment_id` with the key secret).
  3. It **fetches the payment from Razorpay** and checks status, amount, currency and order id before the cart completes.
  4. Webhooks are signature-verified and reconcile later events.
- **Invoice:** business channel only, enforced on the server.
- **No client-reported payment status is ever trusted.**
- **PayPal:** the existing sandbox provider is hardened in Phase 0 (S1) because the USD PoC still runs until Phase 1. It is removed from checkout when the India region replaces USD.

### D11 Search: pending your review
- **Recommended:** Medusa's **Search module with the PostgreSQL provider** for keyword search, typo tolerance (pg_trgm), filters and sorting on published products.
- **Risk:** the Search module is new (v2.21.1). A spike at the start of Phase 2 must confirm facets and filter support. The fallback is a custom `query.index()` implementation with the Index module, or Meilisearch in Docker.
- **Revision 2 note:** revision 1 also proposed semantic search through the AI service, merged with keyword results. That part is deferred with the chatbot; the future integration can add it (RAG_ARCHITECTURE.md).

### D12 Product images: pending your review
- **Recommended:** deterministic, generated product images (category illustration + product name, SVG rendered to WebP), uploaded through the File module (local provider) by the seeder.
  - These are honest demo assets with no licensing questions.
  - Vendors upload real images through the portal.
- **Alternative:** royalty-free photos. This needs per-image licence checks and attribution, and the photos rarely match generated product names.

---

## 5. Backend module map

| Module | New? | Models (summary) | Phase |
|---|---|---|---|
| `marketplace` | extend | vendor (+ business profile), vendor_member, vendor_document, vendor_offer, marketplace_order, vendor_suborder (+ state), vendor_suborder_item, vendor_suborder_event, vendor_submission, tenant_config | 1, 3, 4 |
| `catalog-ext` | new | brand, attribute_definition, product_attribute_value, product_moderation, category_meta | 1 |
| `engagement` | new | review, question, answer, wishlist_item, recently_viewed, newsletter_subscriber | 2 |
| `serviceability` | new | pincode | 3 |
| `finance` | new | commission_rule, commission_line, ledger_entry, payout, payout_item | 5 |
| `support` | new | ticket, ticket_message | 6 |
| `platform` | new | staff_role_assignment, audit_event, in_app_notification, platform_setting, content_page, analytics_event, daily_metric | 0 (rate-limit store only, no models), 6 |
| `gst` (tax provider) | new | — | 1 |
| `cod`, `razorpay` (payment providers) | new | — | 3 |
| `mock-vendor`, `paypal` | keep → retire PayPal | as today | PayPal removed in Phase 3 |

Pure, unit-tested rules: commission resolution, money allocation, GST split, suborder state machine, payout eligibility,
serviceability, payment-method rules, rate-limit windows.

---

## 6. Core flows

### 6.1 Checkout and split

```
Shopper ─ cart (Medusa) ─ coupon (Promotion) ─ address (Customer) ─ shipping estimate (serviceability + options)
   ▼  POST /store/marketplace/checkout { cart_id, payment: cod | razorpay{order_id,payment_id,signature} | invoice }
 1. validate ownership, channel ⇄ payment method, serviceability, every line routable to an active vendor (lock: cart id)
 2. payment session: provider verifies server-side (Razorpay API fetch + signature); amount/currency only from Medusa
 3. completeCartWorkflow → native ORDER (parent), reservations per line at the vendor's stock location
 4. order.placed → worker: routeOrderToVendors (idempotent): suborders + items + commission lines; notify vendors; SLA timer
 5. response: buyer order view (no internal economics)
```

### 6.2 Vendor fulfilment (if D1 passes)

```
pending ─accept→ accepted ─pack→ processing ─ship(tracking)→ shipped ─deliver→ delivered ─(+7 days)→ completed
   │ reject / SLA expiry            │ cancel                                         │ return requested
   ▼                                ▼                                                ▼
rejected → refund lines        cancelled → order edit + refund          return_requested → returned → refund + reversal
```

Each transition is a workflow with a lock on the suborder, a `vendor_suborder_event`, an audit event and a notification.

### 6.3 Payout run (simulated)
A weekly job, or a manual admin action, runs per vendor:
1. Sum the released ledger balance.
2. Create a payout if the balance reaches the minimum.
3. Mark it `processing`, then `paid` with a simulated reference or `failed` (configurable).
4. Write a ledger debit.

The run is idempotent per (vendor, period). No money moves.

---

## 7. Security architecture

- **Actors:** `customer`, `vendor` (member), `user` (staff). Prefixes: `/store/*`, `/vendors/me/*`, `/admin/*`.
- **Ownership:** another actor's resource answers 404, as in the PoC.
  - Vendor isolation goes through a single `scopedToVendor()` helper, backed by isolation tests for every vendor route.
- **Staff permissions:** default-deny middleware plus the permission map; checks are recorded in audit events.
- **Payments:** amounts only from Medusa. Provider verification happens server-side against the provider API, and payment ids are bound to the cart (S1).
- **Rate limiting:**
  - Redis-backed fixed windows on sign-in, registration, password reset, customer creation, vendor registration and checkout. Memory store when Redis is absent.
  - A limited request returns 429 with `Retry-After`.
  - Lockout after repeated failed sign-ins.
- **Demo mode:** demo logins are shown only with `DEMO_MODE=true`. Documented demo passwords are seeded only into local databases.
- **Validation and files:** zod on every body and query; uploads limited by type and size, stored with random keys.
- **Sessions and secrets:**
  - HTTP-only cookies with `SameSite=Lax` and `Secure` in production. Admin sessions in Redis.
  - Secrets live only in backend environments. Public variables: publishable keys and the Razorpay key id.
- **Audit log:** an append-only `audit_event` for staff and vendor state changes (Phase 6; earlier phases log through the same helper once it exists).

---

## 8. Future AI integration boundary (no AI built now)

The deferred chatbot will be a **client of the marketplace**, like the storefront. What the marketplace guarantees now, details in [RAG_ARCHITECTURE.md](RAG_ARCHITECTURE.md):

| Need | Provided by | Phase |
|---|---|---|
| Search products, product details | Store API (`/store/products`, `POST /store/search`), `GET /store/marketplace/catalog`, product extras | 1–2 |
| Vendor information | `GET /store/marketplace/vendors/:slug` (public); `/vendors/me/*` with the vendor's token (private) | 2, 4 |
| Customer orders | `/store/marketplace/orders*` with the customer's token (owner-only, no internal economics) | 0, 3 |
| Policies and FAQs | `GET /store/marketplace/content` + `content_page` model (also used by the storefront's footer pages) | 2 |
| Authorised commerce operations | The same customer/vendor/admin endpoints, called **on behalf of** the signed-in user with that user's token. No privileged service account | 3+ |
| Change notifications for re-indexing | Medusa events + marketplace events (`marketplace.product.moderated`, `marketplace.suborder.status_changed`, `marketplace.content.updated`) | 1+ |
| Abuse protection | Rate limiter keyed by actor, with room for per-integration client keys | 0 |

No `/ai-tools/*` endpoints, actor-context tokens, AI tables or AI environment variables are created now.

---

## 9. Observability

- Structured JSON logs with request ids. `/health` on every service.
- Medusa's OpenTelemetry hook (`backend/instrumentation.ts`) is kept, and exporting is added in Phase 7.
- Alerts are defined in [DEPLOYMENT_PLAN.md](DEPLOYMENT_PLAN.md).

## 10. Compatibility and migration from the PoC

- New tables and additive columns only, generated with `npx medusa db:generate <module>` + `db:migrate`.
- Existing suborder statuses map one to one onto the new state machine.
- **Breaking API changes** are listed in [API_DESIGN.md §7](API_DESIGN.md) with their callers, and each one is introduced by an OpenSpec change that names them.
- The PoC's demo flows stay runnable until the India seed and the regression e2e suite replace them.
