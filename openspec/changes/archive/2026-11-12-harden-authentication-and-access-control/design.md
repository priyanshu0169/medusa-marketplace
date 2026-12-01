# Design: Harden authentication and access control (Phase 0)

## Context

The audit's findings S1–S5 (`docs/PROJECT_AUDIT.md` §6) are confirmed in code:
- **S1:** `PayPalSandboxProvider.loadCapture()` returns the client's report when `clientSecret` is unset.
- **S2:** `POST /store/marketplace/checkout` never reads the cart's channel.
- **S3:** `loadMarketplaceOrderView()` returns the economics for buyers too, and the allocation route returns payouts.
- **S4:** no limiter exists; Medusa core has none.
- **S5:** `storefront/src/lib/demo-buyers.ts` and `src/app/vendor/page.tsx` render passwords, and `seed-marketplace.ts` always uses them.

The USD PoC keeps running until Phase 1, so PayPal must be safe now even though D10 removes it in Phase 3.

## Goals / Non-Goals

**Goals:**
- Close S1–S5 without changing data models.
- Keep every existing flow working: invoice checkout in Business, the vendor portal, onboarding, admin views.
- Add tests that would fail on the old code.
- Record a route-by-route review of authentication, authorization, ownership and secrets.

**Non-Goals:**
- Staff roles (Phase 6), password reset (Phase 2/4), Razorpay and COD (Phase 3), CAPTCHA, 2FA.

## Decisions

### 1. PayPal: verify with PayPal's API or not at all (S1)
- `paypalAvailable()` (new `src/modules/paypal/availability.ts`) is true only when both `PAYPAL_CLIENT_ID` and `PAYPAL_CLIENT_SECRET` are set. It is used by:
  - the checkout payment rule;
  - `GET /marketplace/storefront-config`, which reports `payments.paypal`;
  - the provider (`authorizePayment` throws `NOT_ALLOWED` without a secret, as defence in depth).
- `loadCapture()` always calls `GET /v2/checkout/orders/:id`. The client-report branch is deleted.
  - Checks: order `status === "COMPLETED"`, `captures[0].status === "COMPLETED"`, amount and currency equal to the session's `expected_*`, and `purchase_units[0].custom_id === expected_cart_id`.
- **Cart binding:** the checkout route adds `expected_cart_id: cart_id` to the payment session data on the server. The client can't set it: the zod schema strips unknown keys, and the route spreads its own value last.
  - This stops a capture made for cart A from paying for cart B.
  - Reuse on the same cart is impossible because a cart completes once.
  - A PayPal order created by another merchant isn't readable with our credentials (404), so it fails too.
- **Checkout schema:** accepts only `paypal_order_id`. The storefront keeps sending the other fields, which are dropped silently (zod `strip`), so the storefront needs no immediate change.
- `getPaymentStatus` reports `CAPTURED` only when `verified_with_paypal` is true.
- *Alternative considered:* server-side create, authorise and capture with webhooks. That is the right production design, but PayPal leaves in Phase 3. The cart-bound API verification closes the bypass at a fraction of the cost.

### 2. Payment methods per channel (S2)
- A pure `allowedPaymentMethods({ channel, paypalAvailable }) → ("invoice" | "paypal")[]` in `src/modules/marketplace/checkout-rules.ts`.
  - Invoice is allowed when `channel === "business"`; PayPal when `paypalAvailable`.
  - Unit-tested.
- The checkout route reads the cart's `sales_channel_id`, then that channel's `metadata.marketplace_channel`, the same metadata the storefront config uses. It makes two `query.graph` calls and doesn't depend on the read-only cart–channel link.
  - It refuses with `MedusaError(INVALID_DATA, "<method> is not available for this cart", "payment_method_not_allowed")` **before** shipping, payment session or `completeCartWorkflow`.
  - A cart whose channel has no marketplace code gets no methods.
- **Storefront:** `PaymentStep` receives `paypalAvailable` from `storefront-config`, in addition to the public client id. When neither method is allowed it renders a notice instead of `InvoiceForm`.

### 3. Buyer view vs internal view (S3)
- `loadMarketplaceOrderView(container, id, { internal })` already separates audit data. The economics move behind the same `internal` flag:
  - order level: `marketplace.vendor_payout_total` and `marketplace_fee_total`, plus `reconciliation`;
  - suborder level: `vendor_payout` and `marketplace_fee`;
  - item level: `reference_price`, `commission_rate`, `vendor_payout` and `marketplace_fee`.
- The admin route (`internal: true`) is unchanged. The buyer route and the checkout response use the default (`internal: false`).
- The allocation route maps lines to buyer fields and drops `totals` and `groups[].totals`.
  - `group-by-vendor.ts` still computes allocations; routing needs them.
- **No storefront change:** buyer pages don't read these fields (checked with grep).
- The vendor inbox keeps the vendor's own payout. That is the vendor's data, not a buyer view.

### 4. Rate limiter (S4)
- **Layout:**
  - Pure core in `src/api/rate-limit/`: `windows.ts` (fixed-window arithmetic, key building, config parsing) and `stores.ts` (`MemoryStore`, `RedisStore`).
  - `middleware.ts` produces Medusa middlewares.
- **Algorithm:**
  - Fixed windows: `incr(key, ttlMs) → {count, ttlMs}`. Over the limit returns 429 with `Retry-After = ceil(ttl/1000)`.
  - Keys are `rl:<rule>:<sha256(part)>`, so Redis never holds raw emails or IPs.
- **Lockout:**
  - The sign-in middleware first checks `lock:<actor>:<hash(identifier)>`.
  - It then counts the attempt in `fail:<actor>:<hash(identifier)>` (15-minute window) **before** the handler runs.
  - Above 10 it sets the lock key for 15 minutes and answers 429.
  - When the response is not a 401 (`res.on("finish")`), the attempt is refunded with a decrement that only touches an existing key. A plain Redis `DECR` would create a key without an expiry.
  - *Changed during implementation:* the first version counted failures only after the response. With Redis that let a fast client send its next attempt before the previous failure was recorded. The full HTTP suite on Redis caught it, and a unit test with a deliberately slow store now covers it.
- **Identifier:** lower-cased trimmed `email` from the JSON body. Medusa parses JSON before route middlewares; this is verified by an HTTP test.
  - Missing identifier: only the per-IP rule applies.
- **IP:** `req.ip`. Behind a proxy this needs a trust-proxy setting; that is recorded as a deployment item (`docs/DEPLOYMENT_PLAN.md` §7) and verified in Phase 7.
- **Store selection:**
  - `RedisStore` (ioredis, added as a direct dependency at the version already in the lockfile, 5.x) when `REDIS_URL` is set; `MemoryStore` otherwise.
  - Redis errors **fail open**: the request is allowed and the error logged once per minute. Availability matters more than limiting during a Redis outage, and the lockout is not a sole control.
- **Config** is read per request from environment variables, so tests and operators can change it without a code change:

  | Variable | Default |
  |---|---|
  | `RATE_LIMIT_ENABLED` | `true` |
  | `RATE_LIMIT_SIGNIN_PER_IDENTIFIER` | 10 |
  | `RATE_LIMIT_SIGNIN_PER_IP` | 30 |
  | `RATE_LIMIT_REGISTER_PER_IP` | 10 |
  | `RATE_LIMIT_RESET_PER_IDENTIFIER` | 5 |
  | `RATE_LIMIT_CHECKOUT_PER_CUSTOMER` | 10 |
  | `RATE_LIMIT_LOCKOUT_FAILURES` | 10 |
  | `RATE_LIMIT_LOCKOUT_MINUTES` | 15 |

- **Matchers:** explicit routes for each actor (`customer`, `vendor`, `user`), with no wildcards across actors, so a typo can't silently match nothing:
  - `/auth/<actor>/emailpass` (sign-in)
  - `/auth/<actor>/emailpass/register`
  - `/auth/<actor>/emailpass/reset-password`
  - `/auth/<actor>/emailpass/update`
  - `POST /store/customers`, `POST /vendors`
  - `POST /store/marketplace/checkout`, keyed by `auth_context.actor_id` and placed after `customerAuth`.
- **Response:** `{ type: "not_allowed", code: "rate_limited", message: "Too many requests. Try again in N seconds." }`.
- *Alternative considered:* a community plugin (`@perseidesjs/medusa-plugin-rate-limit`). Its compatibility with 2.22 is unverified, it adds an external dependency, and it doesn't do identifier lockout.

### 5. Demo mode (S5)
- **Storefront:** `demoMode()` in `src/lib/demo-mode.ts` returns `process.env.DEMO_MODE === "true"`.
  - It is read in the Server Components `/login` and `/vendor`. Both are dynamic, because they read cookies, so the variable is evaluated at request time.
  - A non-`NEXT_PUBLIC_` variable is never inlined into the client bundle (`storefront/node_modules/next/dist/docs/01-app/02-guides/environment-variables.md`, "Runtime Environment Variables").
  - The demo-buyer module is imported only by server code.
- **Backend seed:**
  - `isLocalDatabase(url)` checks the host of `DATABASE_URL`, or `DB_HOST` for the test runner: `localhost`, `127.0.0.1`, `::1`.
  - Non-local: each demo login gets `crypto.randomBytes(18).toString("base64url")` (24 characters), and one block lists email → password on the console.
- **Docs:** README marks the demo table as local-only. In `DEPLOY-RENDER.md` only the paragraph saying the passwords are public changes. That file is otherwise left untouched.

### 6. Review method
`docs/SECURITY_REVIEW.md` has one table row per custom route with these columns:

| Column | Records |
|---|---|
| Auth middleware | Which middleware runs |
| Actor check | How the actor is identified |
| Ownership check | How ownership is enforced, if at all |
| Input validation | Which schema validates the body or query |
| Data returned | What the response exposes |
| Finding | What was found |
| Status | Fixed here / scheduled (phase) |

- A secrets section covers env files, git history (`git log -p` searched for key patterns, reporting names only), client bundles and logs.
- Ownership defects are fixed in this change, each with a test.

## Cross-layer impact

| Item | Change | Callers |
|---|---|---|
| `GET /marketplace/storefront-config` | Adds `payments: { paypal: boolean }` (additive) | Storefront `getStorefrontConfig`, cart page |
| `POST /store/marketplace/checkout` | Payment-method rule (400 `payment_method_not_allowed`); PayPal body only `paypal_order_id`; response without economics | Storefront actions; HTTP tests |
| `GET /store/marketplace/orders/:id` | Response without economics | Order page (no change needed); HTTP test |
| `GET /store/marketplace/carts/:id/allocation` | Lines without payout/fee; no `totals` | Cart page uses only `problems`; HTTP test |
| Rate-limited routes | May return 429 | Storefront actions show `errorMessage(e)` (existing) |

- **Loading, empty and error states:** a 429 surfaces as the existing error toast or `?error=` message. The payment step gains an empty state, "No payment method…".
- **Caching:** none of these routes is cached.
- **Backward compatibility:** the storefront deployed before this change keeps working. The removed fields are unused, PayPal fields are ignored, and invoice was already hidden in Consumer.

## Cart / checkout considerations

| Concern | Decision |
|---|---|
| State ownership | Unchanged: Medusa cart, cookie cart id |
| Channel | The channel is now authoritative on the server for payment methods |
| Region and currency | Unchanged (USD) |
| Authentication | Unchanged (customer token), plus a per-customer checkout limit |
| Shipping | Unchanged |
| Payment | See decisions 1–2 |
| Order creation | Unchanged; refusals happen before `completeCartWorkflow` |
| Partial failure | A PayPal capture that fails verification creates no order; the buyer's PayPal money stays captured in the sandbox and is refunded manually (sandbox only, documented). Automatic refund applies only when Medusa cancels after authorisation, as today |
| Double submission | Unchanged (completed-cart check), plus the rate limit |

## Payment changes

- **Duplicate requests and retries:** a second checkout of a completed cart is refused (existing). A PayPal order bound to cart A can't complete cart B (new).
- **Server-side verification:** the amount and currency come from Medusa's payment session (`expected_amount`, `expected_currency`). The status comes from PayPal's API. The client sends only the PayPal order id.
- **Never logged or returned:** client secret, access tokens, full PayPal API responses. The buyer view keeps only order id, capture id, payer email and `verified_with_paypal`, as today.

## Risks / Trade-offs

- **Rate limits and test suites.** The HTTP suite signs in often from 127.0.0.1.
  - Defaults are per identifier and generous. The new limiter tests use unique emails and lower limits set through `process.env` in the test. The integration runner runs the app in-process, and the config is read per request.
- **Body parsing order.** If Medusa ran custom middlewares before JSON parsing, identifier keys would be empty. An HTTP test asserts per-identifier limiting, and if it fails the middleware parses defensively.
- **Fail-open on Redis errors** weakens limiting during an outage. It is accepted, logged, and alerting is planned (`docs/DEPLOYMENT_PLAN.md` §10).
- **Local PayPal stops working without a secret.** This is intended. README explains it, and invoice still works in Business.

## Migration Plan

1. Deploy backend and storefront together. The order doesn't matter, because every change is backward compatible for the old storefront.
2. Rollback is a revert of the commits. There are no data or schema changes.

## Open Questions

- Trust-proxy configuration for Render (Phase 7 verification).
