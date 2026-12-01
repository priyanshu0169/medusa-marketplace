# demo-mode Specification

## Purpose
Keeps the published demo credentials local: the sign-in pages list demo logins only when explicitly enabled, and the seed uses the documented passwords only for databases on the same machine.

## Requirements

### Requirement: Demo login lists
The shopper sign-in page `/login` and the vendor sign-in page `/vendor` SHALL list demo logins only when the storefront's server environment sets `DEMO_MODE=true`. Otherwise the rendered HTML SHALL contain no demo email address or password.

#### Scenario: Demo mode off
- **WHEN** the storefront runs without `DEMO_MODE` and a visitor opens `/login` or `/vendor`
- **THEN** the page shows only the sign-in form, and the HTML contains neither `demo-buyer-1` nor `demo-vendor-1`

#### Scenario: Demo mode on
- **WHEN** the storefront runs with `DEMO_MODE=true`
- **THEN** `/login` lists the three demo shoppers and `/vendor` lists the two demo vendors with their passwords, as before

### Requirement: Seeded demo passwords
The seed SHALL give demo logins their documented passwords only when the target database host is local (`localhost`, `127.0.0.1` or `::1`). For any other host it SHALL give each demo login a random password of at least 20 characters, print each one once to the console, and never store it in plain text.

#### Scenario: Seeding a hosted database
- **WHEN** `npm run seed` runs with `DATABASE_URL` pointing at a non-local host
- **THEN** signing in as `purchasing@northside-clinic.example` with `demo-buyer-1` fails, and the console output lists a generated password for that login

#### Scenario: Seeding the local database
- **WHEN** the seed runs against `localhost:5433` or `localhost:5434`
- **THEN** the demo logins work with the passwords documented in README

## Evidence
- `storefront/src/lib/demo-mode.test.ts` and a browser check of `/login` and `/vendor` with and without `DEMO_MODE`.
- `backend/src/scripts/__tests__/demo-passwords.unit.spec.ts` (host check, generated passwords) and `backend/integration-tests/http/seed-passwords.spec.ts` (the real seed against a non-local URL) (archived change `2026-11-12-harden-authentication-and-access-control`).

## Known Gaps
- The generated passwords are shown only in the seed's console output; there is no reset flow for demo logins yet.
