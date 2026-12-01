# Security

NexaMart is a portfolio project under active development. It has security controls that are designed and tested,
but it has **not** had an external security audit and is not production-ready. The route-by-route Phase 0 review is
in [SECURITY_REVIEW.md](SECURITY_REVIEW.md).

## Implemented controls

### Authentication
- Medusa `emailpass` authentication with separate actor types: `customer`, `vendor` (custom actor) and admin users.
- Storefront sessions are HTTP-only, `SameSite=Lax` cookies holding the Medusa JWT, with `Secure` set in
  production builds. No secret is exposed to client components; `NEXT_PUBLIC_PAYPAL_CLIENT_ID` is the only public
  variable, and it's public by design.
- Medusa refuses to start in production without `JWT_SECRET` and `COOKIE_SECRET`; the Render blueprint generates
  random values.

### Authorization and vendor isolation
- Vendor routes are scoped to the authenticated vendor (`app_metadata.vendor_id`). Another vendor's product or
  suborder answers 404, so record existence isn't leaked.
- Rejected and suspended vendors can't edit their catalog; inactive vendors' products can't be checked out.
- Shopper-facing responses (order view, checkout response, cart allocation) never include commission rates, vendor
  payouts, marketplace fees or reference prices. The tests scan responses recursively, including Medusa's native
  field expansion.
- Sales-channel visibility is enforced by Medusa through publishable keys.

### Payments
- Prices come only from Medusa's pricing module. The client sends variant ids and quantities.
- Payment methods are decided on the server per channel and customer group: invoice only for verified businesses in
  the Business channel; anything else answers `payment_method_not_allowed` before an order exists.
- PayPal captures are read from PayPal's API and must be `COMPLETED`, for the exact cart total and currency, and bound
  to the cart (`custom_id`). The provider refuses non-sandbox API URLs. If an order can't be created after payment,
  the capture is refunded.
- Cash on delivery takes its amount from Medusa's payment session, never from the client.

### Abuse protection
- Rate limits (configurable through `RATE_LIMIT_*`): sign-in 10 per IP and email and 30 per IP per minute;
  registration 10 per IP; password reset 5 per IP and email; checkout 10 per customer.
- Lockout for 15 minutes after 10 failed sign-ins per email and route. Over-limit requests get 429 with `Retry-After`.
- Counters live in Redis when `REDIS_URL` is set, so they're shared across processes.

### Input validation and data integrity
- Zod schemas on every custom route body; unknown keys are stripped.
- Unique constraints for idempotency (one suborder per order and vendor, unique idempotency keys).
- Locks around concurrent admin moderation and business-verification decisions (the second decision gets 409).
  Vendor accept/reject checks that the suborder is still pending; a lock for that step is still open.
- GSTIN format, state-code and checksum validation for business verification.

### Secrets and demo data
- No secrets are committed. Environment files are git-ignored; the templates hold placeholders or throwaway local
  values (`supersecret`, `nexamart-local`) that must never be used on a host.
- Demo passwords are seeded only into local databases; seeding any other database generates random passwords.
- The demo-login list on the sign-in pages appears only with `DEMO_MODE=true`.
- All seeded people and companies are synthetic and use reserved `.example` domains.

## Open items

| Item | Plan |
|---|---|
| Admin staff roles (Medusa's built-in RBAC is an Enterprise feature) | Phase 6: custom role and policy middleware |
| Email verification and password reset | Phase 2 (customers) and Phase 4 (vendors); reset routes are already rate-limited |
| Audit log for admin actions beyond vendor submissions | Phase 6 |
| Rate limits key on `req.ip`; behind a proxy every client shares the proxy's address | Configure proxy trust per host and verify (Phase 7); per-email limits and lockout already work behind a proxy |
| Concurrent accept/reject on one vendor suborder isn't locked (only a status check) | Phase 4 (vendor portal) |
| One auth identity per email across customer and vendor actor types | Accepted for now; lockout is counted per actor type |
| Vendor routing runs inside the checkout request | Phase 7: durable background job with retries and alerting |
| Security headers, CSP, dependency scanning and an external review | Phase 7 |

## Reporting a vulnerability

Please don't open a public issue for a security problem. Use GitHub's private vulnerability reporting
(Security → Report a vulnerability) on this repository.
