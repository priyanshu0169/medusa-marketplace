# vendor-onboarding Specification

## Purpose
Self-service vendor registration and catalog upload, with products kept hidden until an admin approves the vendor application in the Medusa admin.

## Requirements

### Requirement: Vendor registration
Registration SHALL create a Medusa auth identity for actor type `vendor`, then (via `POST /vendors` with the registration token) a vendor with status `onboarding` using the vendor-portal integration, bound to that identity. A login that already belongs to a vendor SHALL be refused.

#### Scenario: New vendor registers
- **WHEN** a company registers at `/vendor/register` with a new email
- **THEN** a vendor with status `onboarding` exists and the vendor is taken to the catalog upload page

### Requirement: Catalog upload
Vendors with status `active` or `onboarding` SHALL add products one at a time or by CSV (1–200 rows, one variant each) with title, SKU, INR price (tax-inclusive), stock, consumer flag, and optional category handle, brand slug and attributes. SKUs SHALL match `[A-Za-z0-9._-]`; a SKU repeated in the upload or already in the vendor's catalog (case-insensitive) SHALL reject the whole request. Rejected and suspended vendors' catalogs SHALL be locked.

#### Scenario: Duplicate SKU
- **WHEN** an upload contains a SKU already in the vendor's catalog
- **THEN** the request fails with "SKUs already in your catalog: <sku>" and no product is created

#### Scenario: Unknown category or inactive brand
- **WHEN** a row names a category handle that doesn't exist or an inactive brand
- **THEN** the request fails with 400 naming the row, and no product is created

### Requirement: Draft until approved
Products of an `onboarding` vendor SHALL be created with moderation status `pending` and stay invisible in the storefront; so SHALL new products of an `active` vendor. Products are listed in the Business channel and, when flagged, also in Consumer. The buyer price SHALL be the price the vendor entered, with no markup.

#### Scenario: Pending vendor's products hidden
- **WHEN** an onboarding vendor uploads products
- **THEN** none of them appear in the storefront catalog

#### Scenario: Price as entered
- **WHEN** a vendor adds a product priced at ₹2,499
- **THEN** once approved, its calculated price in the vendor's region is 2499

### Requirement: Admin review
Admins SHALL approve or reject applications from the Marketplace page; only `onboarding` or `rejected` vendors can be reviewed. Approving SHALL activate the vendor, create its stock location if missing, and approve its pending products. Rejecting SHALL require a note of at least 3 characters and keep products hidden.

#### Scenario: Approve
- **WHEN** an admin approves an onboarding vendor with pending products
- **THEN** the vendor becomes `active`, has its own stock location, and its products appear in the storefront

#### Scenario: Review an active vendor
- **WHEN** an admin tries to review a vendor that is already `active`
- **THEN** the request is refused with "Vendor is active; only applications can be reviewed"

## Evidence
- HTTP: `marketplace-checkout.spec.ts` (register → upload drafts hidden → duplicate SKU refused → approve → live; reject keeps products hidden).
- `e2e/demo.spec.ts` (manual) covers the portal and admin flow.

## Known Gaps
- No document upload, KYC, contract acceptance, payout setup or email notifications.
- No images, options, categories or price tiers; prices are USD only.
