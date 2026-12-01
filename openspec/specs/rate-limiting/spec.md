# rate-limiting Specification

## Purpose
Limits how often sign-in, registration, password reset and checkout can be called, per IP, email or customer, and locks an email after repeated failed sign-ins, so the marketplace resists credential stuffing and request floods.

## Requirements

### Requirement: Limited routes
The backend SHALL limit, per fixed time window, requests to: sign-in, registration and password reset for actors `customer`, `vendor` and `user` (emailpass); `POST /store/customers`; `POST /vendors`; and `POST /store/marketplace/checkout`. An over-limit request SHALL be answered with HTTP 429, a `Retry-After` header in seconds and code `rate_limited`, without running the route handler.

#### Scenario: Repeated sign-in for one email
- **WHEN** a client sends 11 sign-in requests for the same email to `POST /auth/customer/emailpass` within one minute
- **THEN** the 11th response is 429 with code `rate_limited` and a `Retry-After` header between 1 and 60

#### Scenario: Another email is unaffected
- **WHEN** the same client then signs in with a different email and the correct password
- **THEN** the sign-in succeeds

#### Scenario: Checkout flood
- **WHEN** one customer submits more than 10 checkout requests within one minute
- **THEN** the requests above the limit get 429 and create no order

### Requirement: Default limits
The default limits SHALL be: sign-in 10 per minute per IP and identifier, and 30 per minute per IP; registration (auth register, `POST /store/customers`, `POST /vendors`) 10 per minute per IP; password reset 5 per minute per IP and identifier; checkout 10 per minute per customer. Each limit SHALL be configurable through backend environment variables.

#### Scenario: Configured lower limit
- **WHEN** the backend runs with the sign-in limit per IP + identifier set to 3
- **THEN** the 4th sign-in for one email within a minute gets 429

### Requirement: Sign-in lockout
After 10 failed sign-ins (HTTP 401) for one identifier and actor type within 15 minutes, further sign-in attempts for that identifier SHALL get 429 with code `rate_limited` for 15 minutes, even with the correct password. Successful sign-ins SHALL NOT count as failures.

#### Scenario: Password guessing
- **WHEN** 10 wrong passwords are tried for one vendor email within 15 minutes, from any IPs
- **THEN** the next attempt with the correct password gets 429, and the identifier signs in normally after the lockout ends

### Requirement: Counter store
Counters SHALL be kept in Redis when `REDIS_URL` is set and in process memory otherwise. If Redis cannot be reached, the limiter SHALL let the request through and log an error without the identifier in clear text.

#### Scenario: No Redis configured
- **WHEN** the backend runs without `REDIS_URL`
- **THEN** the limits still apply within that process

## Evidence
- `backend/src/api/rate-limit/__tests__/rate-limit.unit.spec.ts`: windows, hashed keys, configuration, fail-open, lockout (including a slow-store race and expiry).
- `backend/integration-tests/http/security.spec.ts`: per-email sign-in limit with `Retry-After`, lockout despite the right password, registration per IP, checkout per customer; run with and without Redis (archived change `2026-11-12-harden-authentication-and-access-control`).

## Known Gaps
- Limits key on `req.ip`; behind Render's proxy every client would share the proxy IP until proxy trust is configured (deployment item).
- Redis errors fail open (logged once a minute); there is no alert yet.
