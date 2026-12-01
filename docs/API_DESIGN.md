# API design: NexaMart

Date: 2026-11-05 · Status: **approved scope, revision 2**. AI endpoints are removed because the RAG chatbot is deferred, and §5 describes the future integration surface. Exact request and response shapes are fixed in each OpenSpec change's spec deltas.

---

## 1. Conventions

- **Native first:** where Medusa's Store or Admin API already does the job, the frontends call it directly through `@medusajs/js-sdk`.
  Examples are listing products, the cart, promotions, customer addresses and password reset. Custom routes exist only for marketplace concepts.
- **Prefixes and auth:**

  | Prefix | Actor | Auth |
  |---|---|---|
  | `/store/*` | anonymous or customer | Publishable key (channel) + optional customer JWT |
  | `/store/marketplace/*` (owner data) | customer | JWT required |
  | `/vendors/*` | vendor member | `authenticate("vendor", ["bearer"])`; `vendor_id` resolved from the member |
  | `/admin/marketplace/*` | staff user | Medusa admin auth + permission middleware (default deny) |
  | `/hooks/*` | payment providers | Signature verification (Razorpay webhook secret) |

- **Errors:** Medusa's error shape `{type, message}`.

  | Status | When |
  |---|---|
  | 400 | Validation (zod) |
  | 401 | Unauthenticated |
  | 403 | Authenticated staff without the permission. Never returned for vendor/customer ownership |
  | 404 | Not found **or not owned** |
  | 409 | State conflict (wrong suborder status, duplicate) |
  | 429 | Rate limited |

- **Lists:** `?limit` (default 20, max 100), `?offset`, `?order=field` or `-field`, and filters as query params validated with zod.
  The response is `{ <items>, count, limit, offset }`.
- **Idempotency:** state-changing POSTs that a user might retry accept an `Idempotency-Key` header, stored for 24 h per actor:
  checkout, vendor decisions, refunds, payout runs.
- **Money:** amounts in major units as numbers with currency code (Medusa convention). Internal economics (commission, payout) are
  **never** included in `/store/*` responses.
- **Breaking changes** to existing endpoints are marked **BREAKING** below with their callers.

---

## 2. Store API: shopper

### 2.1 Native Medusa endpoints used directly

| Need | Endpoint |
|---|---|
| Products, variants, prices, categories, collections | `GET /store/products`, `GET /store/product-categories`, `GET /store/collections` |
| Search | `POST /store/search` (Search module, PostgreSQL provider) |
| Cart, lines, promotions | `POST /store/carts`, `POST /store/carts/:id/line-items`, `POST /store/carts/:id/promotions`, `DELETE /store/carts/:id/promotions` |
| Shipping options | `GET /store/shipping-options?cart_id=` |
| Customer, addresses | `POST /store/customers`, `GET/POST /store/customers/me`, `…/me/addresses` |
| Password reset | `POST /auth/customer/emailpass/reset-password`, `POST /auth/customer/emailpass/update` |
| Native order (fallback) | `GET /store/orders/:id` |

### 2.2 Custom store endpoints

| Method + path | Purpose | Notes |
|---|---|---|
| `GET /marketplace/storefront-config` | Bootstrap: region, channels, brand, feature flags | Existing; adds `features`, `support` |
| `GET /store/marketplace/offers?variant_ids=` | Vendor attribution for the given variants | **BREAKING** (storefront `/`, PDP): now requires `variant_ids`, scoped to the publishable key's channel, max 200 ids |
| `GET /store/marketplace/catalog` | Listing with marketplace filters: `category`, `brand`, `vendor`, `price_min/max`, `rating_min`, `in_stock`, `sort=relevance/price/-price/newest/rating/bestselling`, pagination | Combines the Search module with ratings and stock flags |
| `GET /store/marketplace/search/suggest?q=` | Typeahead: products, categories, brands (max 8) | Rate-limited |
| `GET /store/marketplace/home` | Homepage sections: banners, featured categories, trending, best sellers, new arrivals, featured vendors, campaigns | Cached 60 s |
| `GET /store/marketplace/products/:handle/extras` | Specifications, rating summary, vendor card, related products, Q&A count | |
| `GET /store/marketplace/vendors/:slug` | Vendor storefront profile, rating, policies, delivery info | Only active vendors |
| `GET /store/marketplace/vendors/:slug/products` | Vendor's published products (paginated) | |
| `GET /store/marketplace/products/:id/reviews` | Approved reviews, rating histogram | |
| `POST /store/marketplace/products/:id/reviews` | Create a review (verified purchase, delivered order line) | Customer; 409 if already reviewed |
| `GET /store/marketplace/products/:id/questions`, `POST …/questions` | Q&A | Post requires customer; moderated |
| `GET/POST/DELETE /store/marketplace/wishlist[/:product_id]` | Wishlist | Customer |
| `POST /store/marketplace/recently-viewed` | Record a product view (customer) | Anonymous users keep it in a cookie |
| `GET /store/marketplace/serviceability?pincode=&variant_ids=` | Deliverable?, COD allowed?, ETA range | Public, rate-limited |
| `GET /store/marketplace/carts/:id/summary` | Vendor-grouped cart (lines per vendor, vendor names, per-vendor shipping), problems | **Replaces** `…/allocation` for the shop. **BREAKING** for `cart/page.tsx`: the old route stays for one release returning only `problems` |
| `POST /store/marketplace/payments/razorpay/order` | Create a Razorpay order for the cart total (server-side amount) | Customer, owner |
| `POST /store/marketplace/checkout` | Complete checkout: `{cart_id, payment: {method: "cod"} or {method: "razorpay", razorpay_order_id, razorpay_payment_id, razorpay_signature} or {method: "invoice"}}` | **BREAKING:** the PayPal body is removed for INR; `invoice` is refused outside the business channel (400 `payment_method_not_allowed`); `Idempotency-Key` supported |
| `GET /store/marketplace/orders` | Order history (paginated) | Existing; adds pagination |
| `GET /store/marketplace/orders/:id` | Buyer order view: packages per vendor, statuses, tracking timeline | **BREAKING:** removes `reference_price`, `commission_rate`, `vendor_payout`, `marketplace_fee` |
| `POST /store/marketplace/orders/:id/cancel` | Cancel lines not yet shipped | Customer, owner; per-vendor rules |
| `POST /store/marketplace/orders/:id/returns` | Request a return: `{items:[{line_item_id, quantity, reason}], note}` | Within the return window |
| `GET /store/marketplace/returns` | Customer's returns and refund status | |
| `GET /store/marketplace/notifications`, `POST …/:id/read` | In-app notifications | |
| `POST /store/marketplace/newsletter` | Subscribe (double opt-in) | Public, rate-limited |
| `POST /store/marketplace/tickets`, `GET …`, `POST …/:id/messages` | Support tickets | Customer |
| `POST /store/marketplace/events` | First-party analytics events (batched) | Public, rate-limited, no PII in properties |
| `GET /store/marketplace/content?type=policy|faq` | Published policies and FAQs (title, slug, `updated_at`, `version`) | Public; also the future chatbot's knowledge source |
| `GET /store/marketplace/content/:slug` | One published page as Markdown | Public; 404 for drafts and staff/vendor-only pages |

---

## 3. Vendor API (`/vendors/*`)

| Method + path | Purpose | Permission (vendor role) |
|---|---|---|
| `POST /vendors` | Register vendor + owner member (registration token) | — (existing) |
| `GET/POST /vendors/me` | Profile, business details, pickup address, policies | read: all; write: owner, manager |
| `GET/POST/DELETE /vendors/me/members[/:id]` | Invite or disable team members | owner |
| `GET/POST /vendors/me/documents` | KYC/business documents (upload via the File module) | owner |
| `GET /vendors/me/dashboard?from=&to=` | KPIs: sales, orders, AOV, pending actions, low stock, rating | all |
| `GET /vendors/me/products` | Own products with moderation status, stock, filters | all (existing; adds filters, pagination) |
| `POST /vendors/me/products` | Create products with options/variants, images, category, brand, attributes | owner, manager (existing; **BREAKING** body: `price` replaces `reference_price`) |
| `GET/POST /vendors/me/products/:id` | Read or update a product; editing a published product creates a change for re-approval when the category or title changes | owner, manager |
| `POST /vendors/me/products/:id/submit` | Submit a draft for approval | owner, manager |
| `POST /vendors/me/products/import` | CSV import (preview + commit) with variants and image URLs | owner, manager |
| `GET/POST /vendors/me/inventory` | Stock levels at the vendor's location, low-stock threshold | all / owner, manager |
| `GET /vendors/me/suborders` | Inbox with filters: status, date, SLA due | all (existing; adds filters, pagination) |
| `GET /vendors/me/suborders/:id` | Detail: lines, ship-to, timeline, documents | all |
| `POST /vendors/me/suborders/:id/decision` | Accept / reject | owner, manager, staff (existing) |
| `POST /vendors/me/suborders/:id/fulfil` | Create a fulfilment for the vendor's lines | owner, manager, staff |
| `POST /vendors/me/suborders/:id/ship` | Add carrier + tracking number, mark shipped | owner, manager, staff |
| `POST /vendors/me/suborders/:id/deliver` | Mark delivered (demo; production uses carrier webhooks) | owner, manager |
| `POST /vendors/me/suborders/:id/cancel` | Cancel before shipping, with reason | owner, manager |
| `GET /vendors/me/returns`, `POST /vendors/me/returns/:id/receive` | Returns for own lines; receive and inspect | owner, manager, staff |
| `GET /vendors/me/reviews`, `POST /vendors/me/reviews/:id/reply` | Reviews of own products | owner, manager |
| `GET /vendors/me/questions`, `POST /vendors/me/questions/:id/answers` | Answer questions | owner, manager, staff |
| `GET /vendors/me/earnings?from=&to=` | Ledger summary: held, available, paid; commission breakdown | owner, manager |
| `GET /vendors/me/ledger` | Ledger entries (paginated) | owner, manager |
| `GET /vendors/me/payouts`, `GET /vendors/me/payouts/:id` | Payout history and statement | owner, manager |
| `GET/POST /vendors/me/tickets…` | Support tickets with the marketplace | all |
| `GET /vendors/me/notifications`, `POST …/:id/read` | In-app notifications | all |
| `GET /vendors/me/help`, `GET /vendors/me/help/:slug` | Vendor help pages (`content_page` with audience `vendor`) | all |

**Isolation rule for every route above:** `vendor_id` comes from the authenticated member. A path id that belongs to another vendor
answers **404**. Tests assert this for every route with a second vendor's ids.

---

## 4. Admin API (`/admin/marketplace/*`)

| Method + path | Purpose | Permission |
|---|---|---|
| `GET /admin/marketplace/dashboard?from=&to=` | GMV, net revenue, orders, customers, vendors, AOV, conversion, pending approvals/orders/refunds, trends, top vendors/products, recent transactions | `dashboard.read` |
| `GET /admin/marketplace/vendors`, `GET …/:id` | Vendors with filters, performance, documents | `vendors.read` (existing) |
| `POST /admin/marketplace/vendors/:id` | Update status (activate, suspend with reason), profile fields | `vendors.write` (existing) |
| `POST /admin/marketplace/vendors/:id/review` | Approve / reject application | `vendors.approve` (existing) |
| `POST /admin/marketplace/vendors/:id/documents/:doc_id/verify` | Verify / reject a document | `vendors.approve` |
| `GET /admin/marketplace/products/moderation` | Approval queue | `catalog.moderate` |
| `POST /admin/marketplace/products/:id/moderation` | Approve / reject / request changes with reason | `catalog.moderate` |
| `GET/POST /admin/marketplace/brands[/:id]`, `…/attributes[/:id]`, `…/category-meta/:category_id` | Catalog extensions | `catalog.write` |
| `GET /admin/marketplace/orders`, `GET …/:order_id` | Parent orders with suborders, payments, shipping status | `orders.read` (existing; adds filters) |
| `POST /admin/marketplace/suborders/:id/retry` | Safe retry | `orders.write` (existing) |
| `POST /admin/marketplace/suborders/:id/cancel` | Cancel a suborder (refund) | `orders.write` |
| `GET /admin/marketplace/returns`, `POST …/:id/approve`, `POST …/:id/refund` | Returns and refunds | `refunds.write` |
| `GET/POST /admin/marketplace/commission-rules`, `POST …/:id/close` | Commission rules (versioned) | `finance.write` |
| `GET /admin/marketplace/commission-lines?vendor_id=&order_id=` | Commission history | `finance.read` |
| `GET /admin/marketplace/payouts`, `POST /admin/marketplace/payouts/run`, `POST …/:id/retry` | Payout runs (simulated) | `finance.write` |
| `GET /admin/marketplace/ledger?vendor_id=` | Ledger | `finance.read` |
| `GET /admin/marketplace/reviews`, `POST …/:id/moderate` | Review moderation | `reviews.moderate` |
| `GET /admin/marketplace/questions`, `POST …/:id/moderate` | Q&A moderation | `reviews.moderate` |
| `GET/POST /admin/marketplace/tickets…` | Support desk | `support.*` |
| `GET /admin/marketplace/audit-events` | Audit log | `audit.read` |
| `GET/POST /admin/marketplace/staff-roles` | Role assignments | `roles.write` (super_admin) |
| `GET/POST /admin/marketplace/settings` | Platform settings (return window, SLA hours, min payout, hold days, feature flags) | `settings.write` |
| `GET /admin/marketplace/reports/:name?from=&to=&format=csv` | Sales, vendor, tax (TCS/TDS), payout reports | `reports.read` |
| `GET/POST /admin/marketplace/content[/:id]`, `POST …/:id/publish` | Policies, FAQs and help pages (versioned) | `content.write` |

Native Admin API (`/admin/products`, `/admin/orders`, `/admin/customers`, `/admin/promotions`, `/admin/inventory-items`, `/admin/stock-locations`,
`/admin/product-categories`) is used as is. Sensitive native routes get an extra permission guard (for example `/admin/users`,
`/admin/api-keys` and `/admin/payments/*/refund` are limited to `super_admin`/`finance`).

---

## 5. Future integration surface (no AI endpoints now)

The deferred RAG chatbot will use the **same** endpoints as the frontends, with the acting user's own token. It gets no special tool
endpoints and no service account. The capability map and the authentication options are in [RAG_ARCHITECTURE.md §3–§4](RAG_ARCHITECTURE.md).
Conventions that keep this possible:
- Business rules are enforced in routes and workflows, never only in pages. For example, payment methods per channel are checked on the server from Phase 0.
- Business-rule errors carry a stable `code` (`payment_method_not_allowed`, `rate_limited`, `not_found`).
- Custom routes keep their documented shapes. Changes are marked **BREAKING** in their OpenSpec change, and Phase 7 publishes an OpenAPI description.
- The rate limiter's key can include a client id, so an integration can get its own budget.

## 6. Webhooks and events

| Event / hook | Producer | Consumers |
|---|---|---|
| `order.placed` | Medusa | Route to vendors, notifications, analytics |
| `marketplace.suborder.status_changed` | Suborder workflows | Ledger, notifications, metrics; future integrations |
| `marketplace.product.moderated` | Moderation workflow | Search re-index, vendor notification; future integrations |
| `product.updated` / `product.created` | Medusa | Search index; future integrations |
| `auth.password_reset` | Medusa | Email (customer, vendor) |
| `POST /hooks/razorpay` | Razorpay | Payment captured/failed/refunded reconciliation (signature verified) |
| Scheduled: `suborder-sla` (hourly) | Worker | Auto-reject expired pending suborders |
| Scheduled: `ledger-release` (hourly) | Worker | Move held → available after hold days |
| Scheduled: `payout-run` (weekly) | Worker | Simulated payouts |
| Scheduled: `daily-metrics` (nightly) | Worker | Rebuild `daily_metric` |

---

## 7. Existing callers affected

| Change | Callers to update |
|---|---|
| Offers endpoint requires `variant_ids` + channel scope | `storefront/src/app/(shop)/page.tsx`, `products/[handle]/page.tsx`, `marketplace-checkout.spec.ts` |
| **Phase 0 (S3):** the buyer order view, checkout response and allocation drop internal economics | `orders/[id]/page.tsx` and `cart/page.tsx` (neither reads them), HTTP tests asserting payout/fee on the buyer view (moved to the admin view) |
| **Phase 0 (S1):** the PayPal checkout body accepts only `paypal_order_id`; other client-reported fields are ignored; PayPal needs server credentials | `storefront/src/app/actions.ts`, `payment-step.tsx`, `paypal-provider.unit.spec.ts` |
| **Phase 0 (S2):** invoice refused outside the business channel (400 `payment_method_not_allowed`) | Storefront payment step (already hides it), HTTP tests (use the business channel) |
| **Phase 0 (S4):** rate-limited routes may answer 429 with `Retry-After` | Storefront sign-in, register and checkout actions (show the message), e2e |
| Allocation → cart summary | `cart/page.tsx`, HTTP tests |
| Checkout payment body (COD/Razorpay; invoice channel rule) | `storefront/src/app/actions.ts`, `payment-step.tsx`, HTTP tests, e2e |
| Vendor product body `price` instead of `reference_price` | Vendor portal forms, CSV parser and sample CSV, `vendor-portal.unit.spec.ts`, HTTP onboarding tests |
| Vendor actor id becomes the member id | `/vendors/me/*` handlers, `create-vendor-account.ts`, seed scripts, HTTP tests |
