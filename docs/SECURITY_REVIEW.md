# Security review: Phase 0

Date: 2026-11-05 · Scope: every custom backend route, the storefront's session handling, secrets management and vendor
ownership, at the working tree of the `harden-authentication-and-access-control` change. Findings S1–S11 come from
[PROJECT_AUDIT.md §6](PROJECT_AUDIT.md). New findings in this review are numbered R1 onwards. No secret values were read or
reproduced; environment files were checked for variable names and documented defaults only.

## 1. Summary

| # | Finding | Status |
|---|---|---|
| S1 | PayPal capture trusted from the browser when no secret is set | **Fixed.** Verified with PayPal's API and bound to the cart; refused without the secret |
| S2 | Invoice accepted from any channel | **Fixed.** Server-side payment methods per channel |
| S3 | Shopper responses contain commission and payouts | **Fixed.** Buyer views and allocation exclude economics; the admin view keeps them |
| S4 | No rate limiting or lockout | **Fixed.** Sign-in, registration, reset, customer and vendor creation, checkout; lockout after 10 failures |
| S5 | Public demo credentials | **Fixed.** `DEMO_MODE` gate on the sign-in pages; documented passwords seeded only into local databases |
| S6 | No admin roles (Medusa RBAC is Enterprise-licensed) | Scheduled: Phase 6 (`build-admin-operations-dashboard`, D7) |
| S7 | Public offers endpoint lists every channel's vendor SKUs and variant ids | Scheduled: Phase 1 (`build-marketplace-catalog`: `variant_ids` + channel scope). No economics are exposed (tested) |
| S8 | Product edits not locked for rejected/suspended vendors; concurrent decisions not locked | Scheduled: Phase 1 (`expand-vendor-management`) |
| S9 | No email verification or password reset | Scheduled: Phase 2 (customers), Phase 4 (vendors). Reset routes are already rate-limited |
| S10 | In-memory admin sessions | Phase 0 infrastructure: Redis session store when `REDIS_URL` is set |
| S11 | No audit log beyond vendor submissions | Scheduled: Phase 6 |
| R1 | Session cookies lacked the `Secure` attribute | **Fixed.** `secure` in production builds (both cookie helpers) |
| R2 | Rate limits key on `req.ip`; behind a proxy every client shares the proxy's IP | Open: deployment item. Set the proxy trust for Render and verify in Phase 7 ([DEPLOYMENT_PLAN.md §7](DEPLOYMENT_PLAN.md)). Per-email windows and lockout still work behind a proxy |
| R3 | `JWT_SECRET` / `COOKIE_SECRET` in `.env.template` are the development default `supersecret` | Accepted for local use. Medusa refuses to start in production without them, and `render.yaml` generates random values. Never reuse the template values on a host |
| R4 | One auth identity per email across actor types (customer and vendor share a password) | Accepted (documented PoC behaviour, buyer-accounts spec). Lockout is counted per actor type |
| R5 | The vendor `/vendors/me` response includes the vendor's own `commission_rate` | Accepted: the vendor's own data |

## 2. Route review

**Legend for the auth column:**
- `customer`: `authenticate("customer", ["session","bearer"])`
- `vendor`: `authenticate("vendor", ["bearer"])`
- `admin`: Medusa's default protection of `/admin/*` (user actor)
- `public`: no actor; Store routes still require a publishable key

| Route | Auth | Actor / ownership check | Input validation | Data returned | Finding / status |
|---|---|---|---|---|---|
| `GET /marketplace/storefront-config` | public | — | none (no input) | Region, channels with publishable keys (public by design), branding, `payments.paypal` | OK |
| `GET /store/marketplace/offers` | public (publishable key) | — | none | Variant → vendor id, code, name, integration type, SKU | S7 (Phase 1); no economics (tested) |
| `GET /store/marketplace/carts/:id/allocation` | customer | `cart.customer_id === actor_id`, otherwise 404 | path id | Vendor groups, lines (buyer prices), problems | S3 fixed (tested) |
| `POST /store/marketplace/checkout` | customer + rate limit | Cart owner (404); payment method per channel (S2); PayPal availability (S1) | zod `CheckoutBody` (PayPal: order id only) | Buyer order view | S1–S4 fixed (tested) |
| `GET /store/marketplace/orders` | customer | Filters `customer_id = actor_id` | none | The customer's orders (no economics) | OK (tested) |
| `GET /store/marketplace/orders/:id` | customer | `order.customer_id === actor_id`, otherwise 404 | path id | Buyer order view | S3 fixed (tested) |
| `POST /vendors` | vendor registration token + rate limit | Refuses a token that already has an actor | zod `RegisterVendorBody` | New vendor id, code, name, status | OK |
| `GET /vendors/me` | vendor | `actor_id` is the vendor id | none | Own profile | R5 accepted |
| `GET /vendors/me/products` | vendor | Catalog loaded for `actor_id` only | none | Own offers, stock | OK |
| `POST /vendors/me/products` | vendor | Own vendor; status must be active/onboarding; SKU uniqueness per vendor | zod `CreateVendorProductsBody` (≤ 200 rows) | Own catalog | OK |
| `POST /vendors/me/products/:offer_id` | vendor | Offer looked up in own catalog only, otherwise 404 | zod `UpdateVendorProductBody` | Updated own product | S8 (no status lock) scheduled |
| `GET /vendors/me/suborders` | vendor | `listVendorSuborders({ vendor_id: actor_id })` | none | Own suborders, ship-to, own payout, stock | OK (tested: another vendor sees none) |
| `POST /vendors/me/suborders/:id/decision` | vendor | Workflow loads the suborder by id and answers 404 unless `suborder.vendor.id === actor_id` | zod `VendorDecisionBody` (reason required to reject) | Decision result | OK (tested: 404 for another vendor); S8 locking scheduled |
| `GET /admin/marketplace/vendors`, `POST …/:id`, `POST …/:id/review` | admin | Any admin user | zod for the POSTs | Vendor registry | S6 (no roles) Phase 6 |
| `GET /admin/marketplace/orders`, `GET …/:order_id` | admin | Any admin user | none | Internal view including economics | S6 |
| `POST /admin/marketplace/suborders/:id/retry` | admin | Any admin user | path id | Retry result | S6 |
| `GET /admin/marketplace/mock-vendor-orders`, `GET …/tenants` | admin | Any admin user | none | Demo data | S6 |
| Medusa `/auth/{customer,vendor,user}/emailpass[/register\|/reset-password\|/update]` | native + rate limits | Medusa | Medusa | Tokens | S4 fixed (tested) |
| Medusa `POST /store/customers` | native (registration token) + rate limit | Medusa | Medusa | Customer | S4 fixed |
| Medusa `/store/products`, `/store/orders/:id` with field expansion onto `vendor_offer` | native | Medusa field allow-lists | Medusa | No economics | Tested (S3) |

All protected custom routes answer 401 without a token and to a token of the wrong actor type. A regression test enumerates
the list above.

## 3. Authentication

- **Customers and vendors:** Medusa `emailpass`. Tokens are JWTs held by the storefront in HTTP-only, `SameSite=Lax` cookies, `Secure` in production (R1). Signed-out handling is covered by the buyer-accounts spec.
- **Admin:** Medusa sessions. These are in memory without Redis; the Redis session store comes with the Phase 0 infrastructure (S10).
- **Brute force:** 10 sign-ins per minute per IP and email, and 30 per minute per IP. Lockout after 10 failed sign-ins for one email and actor type, for 15 minutes.
- **Registration:** 10 per minute per IP per route. **Password reset:** 5 per minute per IP and identifier. All limits are configurable (`RATE_LIMIT_*`, see `backend/.env.template`).
- **Open redirect:** `returnTo` is restricted to same-site paths (existing, buyer-accounts spec).

## 4. Authorization and vendor ownership

- **Vendor id source:** every `/vendors/me/*` handler derives the vendor id from `req.auth_context.actor_id`. None reads a vendor id from the path, query or body.
- **Lookups by id:** suborder decisions and product edits look the entity up within the vendor's own records and answer 404 otherwise. The HTTP suite covers another vendor's suborder (404) and a shopper token on vendor routes (401).
- **Customer routes** compare `customer_id` with `actor_id` and answer 404 for anything else.
- **No ownership defects were found** that need a fix in Phase 0. S8 (status lock, decision locking) is a state rule, not an ownership hole, and is scheduled.

## 5. Secrets management

| Check | Result |
|---|---|
| Git-ignored env files | `.env` and `.env.local` are ignored at the root, in `backend/` and in `storefront/` |
| Tracked env files | `backend/.env.template` and `storefront/.env.example` (no real values); `backend/.env.test` (documented local test-database defaults only, `medusa`/`medusa` on localhost) |
| Git history | Searched all commits for common key patterns (Stripe live keys, AWS access keys, private key headers, PayPal secrets, long `client_secret` literals): **no matches** |
| Browser bundle | No client component reads `process.env`. The only public variable is `NEXT_PUBLIC_PAYPAL_CLIENT_ID`, which is public by design. `DEMO_MODE` is server-only |
| Backend responses | No route returns secrets. The buyer view returns PayPal order id, capture id, payer email and `verified_with_paypal` only |
| Logs | The PayPal provider logs no tokens or secrets. The rate limiter logs store errors without identifiers, and store keys are SHA-256 hashes (no raw email or IP) |
| Deployment | `render.yaml` marks secrets `sync: false` and generates JWT/cookie secrets (R3) |

## 6. Breaking API changes in Phase 0

These are also listed in [API_DESIGN.md §7](API_DESIGN.md):
- `GET /store/marketplace/orders/:id` and the `POST /store/marketplace/checkout` response no longer contain:
  - `reconciliation`;
  - `marketplace.vendor_payout_total` / `marketplace_fee_total`;
  - suborder `vendor_payout` / `marketplace_fee`;
  - item `reference_price` / `commission_rate` / `vendor_payout` / `marketplace_fee`.
- `GET /store/marketplace/carts/:id/allocation` no longer contains `totals`, `groups[].totals` or the per-line `vendor_payout` / `marketplace_fee`.
- `POST /store/marketplace/checkout`:
  - invoice outside the business channel, and PayPal without the backend secret, answer 400 `payment_method_not_allowed`;
  - the PayPal body accepts only `paypal_order_id`.
- Rate-limited routes can answer 429 `rate_limited` with `Retry-After`.
- Storefront: demo logins are listed only with `DEMO_MODE=true`.
- Seed: non-local databases get random demo passwords.

## 7. Tests added

| Fix | Tests |
|---|---|
| S1 | `paypal-provider.unit.spec.ts` (12): no secret; forged status; capture not completed; amount and currency; another cart; missing binding; status. `security.spec.ts`: forged PayPal checkout refused, no order; config reports PayPal unavailable |
| S2 | `checkout-rules.unit.spec.ts` (3); `security.spec.ts`: consumer invoice (explicit and omitted) refused, no order; business invoice accepted |
| S3 | `security.spec.ts`: recursive key scan of allocation, checkout response, order view, order history, offers, storefront config, `/store/products` and `/store/orders/:id` with expansions onto `vendor_offer`; admin view keeps and reconciles economics; vendor inbox keeps the vendor's payout; shopper can't call the admin view |
| S4 | `rate-limit.unit.spec.ts` (14, including a slow-store race); `security.spec.ts`: per-email sign-in limit with `Retry-After`, lockout despite the correct password, registration per IP, checkout per customer |
| S5 | `demo-passwords.unit.spec.ts` (4); `storefront/src/lib/demo-mode.test.ts`; manual check of the sign-in pages with and without `DEMO_MODE` |
| Auth | `security.spec.ts`: 19 protected routes → 401 without a token and with the wrong actor's token |
