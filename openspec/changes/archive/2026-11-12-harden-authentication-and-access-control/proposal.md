# Proposal: Harden authentication and access control (Phase 0)

## Why

The audit (`docs/PROJECT_AUDIT.md` §6) found five issues that would be exploitable as soon as the marketplace is reachable by anyone else:

| # | Issue |
|---|---|
| S1 | A "paid" PayPal order can be created without paying when the backend has no PayPal secret |
| S2 | Invoice payment is accepted from the Consumer channel through the API |
| S3 | Shoppers receive commission and payout figures |
| S4 | There is no rate limiting on sign-in, registration or checkout |
| S5 | Demo passwords are public, and the seed puts them into any database, including a hosted one |

These are fixed first, so every later phase builds on a safe base.

## What Changes

- **S1, PayPal verification:**
  - The PayPal provider authorises a payment only after reading the PayPal order **from PayPal's API** with the configured client secret.
  - It checks status `COMPLETED`, a `COMPLETED` capture for exactly the session amount and currency, and `custom_id` equal to the cart id.
  - Client-reported status, amount, currency, capture id and payer email are ignored; the checkout body accepts only `paypal_order_id`.
  - Without a client id **and** secret, PayPal is not offered, and a PayPal checkout is refused before any order exists.
  - `GET /marketplace/storefront-config` reports `payments.paypal` (boolean, additive) so the storefront shows PayPal only when it can be verified.
- **S2, payment methods per channel on the server:**
  - `POST /store/marketplace/checkout` accepts invoice only for carts in the `business` sales channel; others get 400 with code `payment_method_not_allowed` and no order.
  - The rule is a pure, unit-tested function.
  - When no payment method is available, the storefront shows a notice instead of an invoice submit form.
- **S3, no internal economics in customer responses:**
  - Not exposed: `GET /store/marketplace/orders/:id`, the `POST /store/marketplace/checkout` response and `GET /store/marketplace/carts/:id/allocation`.
  - Removed fields: `reference_price`, `commission_rate`, `vendor_payout`, `marketplace_fee`, `vendor_payout_total`, `marketplace_fee_total`, the `reconciliation` block, and allocation `totals`.
  - The admin order view keeps them.
- **S4, rate limiting and lockout:**
  - A backend middleware with fixed windows applies to:
    - sign-in, registration and password-reset routes of `customer`, `vendor` and `user`;
    - `POST /store/customers` and `POST /vendors`;
    - checkout.
  - Over-limit requests get 429 with `Retry-After` and code `rate_limited`.
  - Ten failed sign-ins for one identifier within 15 minutes lock that identifier for 15 minutes.
  - Counters live in Redis when `REDIS_URL` is set, otherwise in memory. Limits are configurable.
- **S5, demo mode:**
  - Demo logins are listed on `/login` and `/vendor` only when the storefront's server environment sets `DEMO_MODE=true`.
  - The seed uses the documented demo passwords only for local databases. For any other database it generates random passwords and prints them once.
- **Reviews:** authentication, authorization, vendor ownership and secrets management are reviewed route by route and recorded in `docs/SECURITY_REVIEW.md`.
  Ownership defects found are fixed in this change with tests; other findings are scheduled with their phase.
- **Security regression tests:** a new HTTP suite and unit tests for S1–S5. Each would fail on the code before this change.

**BREAKING** (each documented in README and `docs/API_DESIGN.md` §7):
- `GET /store/marketplace/orders/:id`, the checkout response and allocation lose the internal-economics fields.
  - Storefront callers (`orders/[id]/page.tsx`, `cart/page.tsx`) don't read them.
  - The HTTP test asserting payout and fee on the buyer view moves to the admin view.
- `POST /store/marketplace/checkout` refuses invoice outside the business channel.
  - The storefront already hides invoice there.
  - HTTP tests use the business channel and keep passing.
- PayPal checkout requires the backend secret. Local setups with only a client id lose the PayPal option; README explains how to add the sandbox secret.
- Rate-limited routes can answer 429. The storefront shows the message, as for any other error.
- Demo logins disappear from the login pages unless `DEMO_MODE=true` is set in `storefront/.env.local`.

## Capabilities

### New Capabilities
- `rate-limiting`: request limits, lockout, the store and configuration.
- `demo-mode`: when demo logins are shown and which passwords the seed may use.

### Modified Capabilities
- `checkout`:
  - Payment methods are enforced on the server.
  - PayPal is available only with server verification.
  - PayPal capture verification reads PayPal's API and binds the capture to the cart.
  - The order-creation response no longer contains reconciliation data.
- `buyer-orders`: buyer views exclude internal economics.
- `cart`: the allocation response excludes internal economics.

## Impact

- **Actors:** anonymous (rate limits on sign-in and registration), customer (checkout, order views), vendor (rate limits, demo list), admin (rate limits on admin sign-in; the admin order view is unchanged).
- **Channels:** business (invoice allowed) and consumer (invoice refused on the server).
- **Backend:**
  - Models, migrations and links: not affected.
  - Workflows: not affected.
  - Payment provider `src/modules/paypal`: verification rewritten.
  - API routes:
    - `POST /store/marketplace/checkout` (payment rules, binds the cart id into the PayPal session, buyer view);
    - `GET /store/marketplace/orders/:id` and `GET /store/marketplace/carts/:id/allocation` (response shape);
    - `GET /marketplace/storefront-config` (additive `payments`).
  - Middlewares: rate limiting on the routes above.
  - New framework-free modules: `checkout-rules.ts` (payment methods per channel) and `rate-limit/` (windows, stores).
  - Seed: password policy for non-local databases.
- **Storefront:** payment step (PayPal availability from the backend; notice when no method is available); `/login` and `/vendor` demo lists behind `DEMO_MODE`; `.env.example`.
- **Admin extension:** not affected.
- **README and docs:**
  - README demo-account section, PayPal setup and rate limits.
  - `DEPLOY-RENDER.md` (the demo-password paragraph only).
  - `docs/SECURITY_REVIEW.md` (new).
- **Touches checkout, payment and authentication: yes. `design.md` covers them.**

## Dependencies

- None. The rate limiter works without Redis. `establish-nexamart-platform-foundation` adds the Redis service but is not required first.

## Out of Scope

- Staff roles and permissions (`build-admin-operations-dashboard`, Phase 6).
- Password reset flows and email (`rebuild-customer-storefront` and `build-vendor-portal-app`).
- Razorpay and COD (Phase 3); removing PayPal (Phase 3).
- Product edits by rejected or suspended vendors (S8) and decision locking (S8); these go to `expand-vendor-management`.
- CAPTCHA, 2FA, SSO.
