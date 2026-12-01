# buyer-accounts Specification

## Purpose
Shopper sign-up, sign-in and sign-out using Medusa's built-in customer authentication (emailpass), with the session held in an HTTP-only cookie by the storefront.

## Requirements

### Requirement: Shopper registration
`/register` SHALL create a Medusa auth identity and a customer (first name, last name, email, optional company and phone) and then sign the shopper in. Passwords shorter than 8 characters SHALL be refused. An email that already has a customer account SHALL be refused with "An account with this email already exists. Sign in instead."

#### Scenario: New shopper
- **WHEN** a visitor submits the form with a new email and an 8+ character password
- **THEN** a customer exists for that email, the shopper is signed in, and they land on `returnTo` with a welcome notice

#### Scenario: Short password
- **WHEN** the password has fewer than 8 characters
- **THEN** the shopper returns to `/register` with the error "Use a password of at least 8 characters"

### Requirement: Login reuse across actor types
Registering as a shopper with an email that already has a vendor login SHALL succeed only when the password matches that login, and SHALL then create the customer for it.

#### Scenario: Vendor becomes a shopper
- **WHEN** a vendor registers as a shopper with their vendor email and password
- **THEN** a customer account is created and the shopper is signed in

### Requirement: Shopper sign-in
`/login` SHALL sign in with email and password. A wrong password SHALL show "Email or password is incorrect". A login without a customer account (for example a vendor-only login) SHALL be refused with "This email has no shopper account yet. Create one first."

#### Scenario: Vendor-only login
- **WHEN** someone signs in at `/login` with a vendor-only login
- **THEN** no session is started and the error asks them to create a shopper account

### Requirement: Session handling
The customer JWT SHALL be stored only in an HTTP-only cookie. Signing in, registering or signing out SHALL clear the shopper's cart cookies. A token whose customer no longer exists SHALL be treated as signed out.

#### Scenario: Customer deleted after sign-in
- **WHEN** the session cookie holds a valid JWT for a customer that no longer exists
- **THEN** the header shows Sign in / Create account and cart pages behave as signed out

### Requirement: Safe post-login redirect
`returnTo` SHALL be honoured only for same-site paths starting with a single `/`; anything else SHALL redirect to `/`.

#### Scenario: Open-redirect attempt
- **WHEN** `returnTo` is `//evil.example` or `https://evil.example`
- **THEN** the shopper is redirected to `/` after sign-in

## Evidence
- Demo sign-in flows: `e2e/demo.spec.ts` (manual).
- Registration, reuse and redirect rules: verified by reading `storefront/src/app/actions.ts` and `storefront/src/lib/medusa.ts`; no automated test.

## Known Gaps
- No email verification, password reset, profile editing or address book.
- Sign-in rate limits and lockout are specified in `rate-limiting`. Behind a reverse proxy they need the proxy-trust setting (deployment item, not yet verified).
