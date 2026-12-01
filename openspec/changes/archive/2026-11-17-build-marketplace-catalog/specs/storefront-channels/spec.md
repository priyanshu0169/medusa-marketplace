## MODIFIED Requirements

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
