# storefront-channels Specification

## Purpose
Bootstraps the storefront from the backend: the brand, the Business (B2B) and Consumer (B2C) sales channels with their publishable keys, and the region used for pricing.

## Requirements

### Requirement: Public storefront bootstrap endpoint
The backend SHALL expose `GET /marketplace/storefront-config` without authentication, returning `region` (the store's default region, or the first region when none is set, or null), `channels` (code, name, sales_channel_id, publishable_key) and `tenants` (branding and enabled channels). Only sales channels with `metadata.marketplace_channel` and non-revoked publishable keys SHALL be listed.

#### Scenario: Bootstrap after seeding
- **WHEN** an anonymous client calls `GET /marketplace/storefront-config` on a database seeded with `npm run seed:nexamart`
- **THEN** the response contains channels with codes `business` and `consumer`, each with a publishable key, a region with `currency_code` `inr`, and one tenant with `is_default: true`

#### Scenario: Revoked key
- **WHEN** a channel's publishable key is revoked
- **THEN** that key's channels are not listed in `channels`

#### Scenario: Legacy fixture
- **WHEN** the database holds only the legacy test fixture (`npm run seed:legacy`), whose single region is USD
- **THEN** the bootstrap region has `currency_code` `usd`

### Requirement: Channel selection
The storefront SHALL let the shopper switch between the default tenant's enabled channels and remember the choice in an HTTP-only cookie. An unknown or disabled channel code SHALL fall back to the tenant's default channel. All Store API calls SHALL use the selected channel's publishable key.

#### Scenario: Switch to Consumer
- **WHEN** a shopper selects Consumer in the header switch
- **THEN** the page reloads at `/` with a channel-change notice, the footer shows the Consumer channel, and the catalog shows only Consumer-channel products

#### Scenario: Tampered channel cookie
- **WHEN** the channel cookie holds a code the tenant has not enabled
- **THEN** the storefront uses the tenant's default channel

### Requirement: Configuration-driven branding
The shop header, footer and page titles SHALL use the default tenant's name, tagline, logo text and colours from the bootstrap response, not hard-coded values.

#### Scenario: Brand rendered from tenant config
- **WHEN** any shop page renders
- **THEN** the header shows the tenant's `logo_text` and the page `<title>` ends with the tenant's `name`

### Requirement: Backend unavailable at bootstrap
If the bootstrap request fails, the storefront SHALL NOT render shop pages with partial data. It SHALL show an error page titled "We can't reach the store right now" with a "Try again" action, and SHALL NOT show the backend URL, stack traces or raw error messages to the shopper.

#### Scenario: Backend stopped
- **WHEN** the backend is not reachable and a shopper opens `/`
- **THEN** the page shows "We can't reach the store right now" and a "Try again" button, and contains no backend URL or stack trace

#### Scenario: Backend comes back
- **WHEN** the backend is running again and the shopper presses "Try again"
- **THEN** the requested shop page renders normally without a full browser reload

## Evidence
- Channel switch and channel-scoped catalog: exercised by `e2e/demo.spec.ts` (manual demo run, not CI).
- Bootstrap response shape, cookie fallback and failure behavior: verified by reading `backend/src/api/marketplace/storefront-config/route.ts` and `storefront/src/lib/medusa.ts`; no automated test.
- Backend-unavailable page and recovery: manual check on the production build, recorded in `openspec/changes/archive/2026-11-03-improve-storefront-error-handling/` (task 4.2); no automated test.

## Known Gaps
- Only one region is used (`regions[0]`); no region or currency selection.
- Only the default tenant is used; white-label tenant selection was removed (README section 5).
