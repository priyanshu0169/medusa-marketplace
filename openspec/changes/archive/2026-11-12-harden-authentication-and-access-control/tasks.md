# Tasks: Harden authentication and access control (Phase 0)

Acceptance for the whole change:
- Every scenario in `specs/` passes.
- `backend npm run typecheck`, `npm run test:unit` and `npm run test:integration:http` pass.
- `storefront npm run typecheck`, `npm test` and `npm run build` pass.
- `docs/SECURITY_REVIEW.md` lists every finding with its status.

## 1. S1: PayPal verification (critical, first)

- [x] 1.1 [backend] Add `src/modules/paypal/availability.ts` with `paypalAvailable()` (client id **and** secret set). Unit-test it.
- [x] 1.2 [backend] Rewrite `loadCapture()` to always read the PayPal order from PayPal's API. In `authorizePayment`:
  - refuse when no secret is configured;
  - require order and capture status `COMPLETED`, an amount and currency match, and `custom_id === expected_cart_id`.
  - `getPaymentStatus` reports CAPTURED only when verified.
- [x] 1.3 [backend] Checkout route: refuse PayPal with 400 `payment_method_not_allowed` when `paypalAvailable()` is false. Add `expected_cart_id` to the PayPal session data on the server. Narrow `PayPalPayment` in `validators.ts` to `paypal_order_id`.
- [x] 1.4 [backend] `GET /marketplace/storefront-config` returns `payments: { paypal: paypalAvailable() }`.
- [x] 1.5 [backend] Update `paypal-provider.unit.spec.ts` with these cases:
  - no secret → refused;
  - forged client status ignored (the API says `APPROVED`) → refused;
  - wrong amount → refused;
  - `custom_id` mismatch → refused;
  - happy path → captured and verified;
  - refund on cancel uses the API.
- [x] 1.6 [storefront] Payment step shows PayPal only when `config.payments.paypal` is true and a public client id exists.
- [x] 1.7 [backend] HTTP test (`security.spec.ts`): with no PayPal secret in the test environment, a PayPal checkout body returns 400 `payment_method_not_allowed`, no order exists for the cart, and the storefront config reports `payments.paypal: false`.
- [x] 1.8 Verify: backend `npm run typecheck`, `npm run test:unit`.

## 2. S2: payment methods per channel

- [x] 2.1 [backend] Add the pure `allowedPaymentMethods()` in `src/modules/marketplace/checkout-rules.ts`, with unit tests covering business/consumer/unknown channel × PayPal available or not.
- [x] 2.2 [backend] Checkout route: read `sales_channel.metadata.marketplace_channel` and refuse disallowed methods with 400 `payment_method_not_allowed` before any shipping, payment or order step.
- [x] 2.3 [storefront] Payment step: when no method is allowed, show "No payment method is available for this channel right now" and no submit control.
- [x] 2.4 [backend] HTTP test: a Consumer-channel cart by invoice (explicit and omitted `payment`) returns 400 with no order created; a Business-channel cart by invoice still succeeds.

## 3. S3: buyer views without internal economics

- [x] 3.1 [backend] `loadMarketplaceOrderView`: put the economics fields and `reconciliation` behind `internal`.
- [x] 3.2 [backend] Allocation route: return buyer line fields only; drop `totals`.
- [x] 3.3 [backend] Update `marketplace-checkout.spec.ts`: the $110/$90/$20 and `reconciles` assertions use the internal (admin) view.
- [x] 3.4 [backend] HTTP tests (`security.spec.ts`):
  - The buyer order view, checkout response and allocation contain none of `reference_price`, `commission_rate`, `vendor_payout`, `marketplace_fee`, `vendor_payout_total`, `marketplace_fee_total`, `reconciliation` or `totals`. Check with a recursive key scan.
  - The admin view (`GET /admin/marketplace/orders/:id` with an admin token) still has them.

## 4. S4: rate limiting and lockout

- [x] 4.1 [backend] Add `src/api/rate-limit/` (windows, `MemoryStore`, `RedisStore`, config from env, middleware factory) and add `ioredis` as a direct dependency at the installed 5.x version.
- [x] 4.2 [backend] Unit tests:
  - window counting and expiry with an injected clock;
  - keys hashed, with no raw email;
  - config defaults and overrides;
  - lockout after N failures;
  - Redis errors fail open.
- [x] 4.3 [backend] Register the middlewares in `src/api/middlewares.ts` for the routes in the spec. Checkout is keyed by customer, after `customerAuth`.
- [x] 4.4 [backend] HTTP tests:
  - the 11th sign-in for one email gets 429 + `Retry-After` + `rate_limited`;
  - another email still signs in;
  - 10 wrong passwords lock the identifier even with the right password;
  - registration is limited per IP;
  - checkout is limited per customer.
  Use unique emails and lowered limits via `process.env` in the test.
- [x] 4.5 [backend] Run the full HTTP suite to confirm the defaults don't break existing tests.

## 5. S5: demo mode

- [x] 5.1 [storefront] Add `src/lib/demo-mode.ts`; `/login` and `/vendor` render demo logins only when `DEMO_MODE=true`. Add `DEMO_MODE=true` to `.env.example` with a "local only" comment.
- [x] 5.2 [storefront] `node:test` for `demoMode()` (unset, `"false"` and `"true"`).
- [x] 5.3 [backend] Seed: add `isLocalDatabase()` and random demo passwords for non-local hosts, printed once. Unit-test the host check (localhost, 127.0.0.1, ::1, Neon-style host, missing URL with `DB_HOST`).
- [x] 5.4 [docs] README demo-account section is local-only and explains `DEMO_MODE`. Edit the demo-password paragraph in `DEPLOY-RENDER.md`, nothing else in that file.
- [x] 5.5 Manual check:
  - `npm run demo` without `DEMO_MODE`: `/login` and `/vendor` show no demo credentials.
  - With `DEMO_MODE=true`: both lists appear.

## 6. Reviews and documentation

- [x] 6.1 [docs] `docs/SECURITY_REVIEW.md`: one row per custom route (auth, actor, ownership, validation, data returned, finding, status), plus sections for authentication, secrets management (env files, git history names-only scan, client bundle check, logs) and vendor ownership.
- [x] 6.2 [backend] Fix any ownership defect found, with a test per defect. Record others with the phase that will fix them.
- [x] 6.3 [backend] HTTP test: every protected custom route answers 401 without a token, and vendor routes refuse a customer token.
- [x] 6.4 [docs] Update `backend/.env.template` (rate-limit variables, `DEMO_MODE`, PayPal secret requirement) and `storefront/.env.example`.
- [x] 6.5 [docs] README: PayPal needs the secret, rate limits, demo mode, the breaking changes.

## 7. Verification

- [x] 7.1 backend `npm run typecheck`, `npm run test:unit`, `npm run test:integration:http`. Record the results.
- [x] 7.2 storefront `npm run typecheck`, `npm test`, `npm run build`.
- [x] 7.3 Manual:
  - Business invoice checkout at http://localhost:8000/cart succeeds.
  - Consumer shows the no-method notice when PayPal is unavailable.
  - The order page still renders packages and totals.

## 8. Verification follow-ups (from `/opsx:verify`)

- [x] 8.1 [backend] HTTP test: allocation of another shopper's cart answers 404 "Cart <id> not found" with no groups (cart spec, "Another shopper's cart").
- [x] 8.2 [backend] HTTP test: the storefront config reports `payments.paypal: true` once both the client id and the secret are set (checkout spec, "Backend with id and secret").
- [x] 8.3 [backend] Unit test: a locked email signs in again once the lockout window has passed (rate-limiting spec, "Password guessing").
- [x] 8.4 [backend] HTTP test `seed-passwords.spec.ts`: the real seed against a non-local `DATABASE_URL` prints generated passwords once; the README passwords fail and the generated ones work (demo-mode spec, "Seeding a hosted database").
- [x] 8.5 [docs] Design decision 2 describes the channel lookup as implemented (two `query.graph` calls).
- [x] 8.6 Verify: backend unit tests; the full HTTP suite without Redis; `security.spec.ts` and `seed-passwords.spec.ts` with Redis.
