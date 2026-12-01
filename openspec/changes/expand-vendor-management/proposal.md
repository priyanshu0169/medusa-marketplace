# Proposal: Expand vendor management

> Status: **approved scope, revision 2**. Part 1 runs in Phase 1 (profile, stock location, statuses); part 2 runs in Phase 4 (members, documents,
> password reset). Specs, design and tasks are written at the start of Phase 1, against the specs archived by the earlier phases.
>
> **Moved (Phase 1):** the vendor stock location, vendor ↔ product ownership and the catalog lock for non-active vendors are specified and built in `build-marketplace-catalog`. The rest of part 1 (business profile, status machine migration) stays here.

## Why

A vendor today is a name, a contact and a commission rate, with one shared login. There is:
- no business identity (GSTIN, PAN, pickup address);
- no document review;
- no team;
- no own stock location.

Marketplaces need all of these before they can route, fulfil, tax and pay correctly. It is also how Mercur and Mirakl model sellers.

## What Changes

- **Vendor business profile:** legal and display name, slug, description, logo and banner, GSTIN, PAN, business type, support contacts, pickup address and pincode, and state code. The state code drives the GST split.
- **Status machine:**
  - `pending → approved → active`, plus `rejected` and `suspended` (with a reason).
  - Today's `onboarding` maps to `pending` in a data migration.
  - Only `active` vendors sell; `suspended` vendors can sign in but can't edit products or accept orders.
- **One Medusa stock location per vendor**, created on approval. Existing vendors get one in a backfill. Offers draw stock from it.
- **Vendor members** (`vendor_member`):
  - The auth identity's actor id becomes the member id, with roles owner/manager/staff.
  - Owners invite members by email (Mailpit locally) and can disable them.
  - At least one active owner is required.
- **Business documents:**
  - Types: GST certificate, PAN, cancelled cheque, address proof.
  - Uploaded privately through the File module; admins verify or reject each with a note.
  - Verification is simulated: no external KYC call.
- **Audit findings S8:**
  - Rejected and suspended vendors can't edit products.
  - Concurrent accept/reject on one suborder is serialised with `acquireLockStep`.
- **Vendor password reset:** through Medusa's `auth.password_reset` event and the SMTP notification provider (part 2).
- **Admin:**
  - The vendor detail page shows profile, documents, members, performance (orders, GMV, cancellation rate, average rating) and status history.
  - Admins can suspend and reactivate a vendor with a reason.
- **BREAKING:** `/vendors/me/*` now resolves `vendor_id` from the member, not from `actor_id`. Callers: every vendor route handler, `create-vendor-account.ts`, seed scripts, vendor portal actions and HTTP tests. A migration creates an owner member for every existing vendor login.

## Capabilities

### New Capabilities
- None. Reuses `vendor-onboarding` and `vendor-portal`.

### Modified Capabilities
- `vendor-onboarding`: business profile fields, documents, statuses, approval creates the stock location.
- `vendor-portal`: members and roles; suspended vendors can't edit products or accept orders.

## Impact

- **Actors:** vendor members, admin.
- **Backend:**
  - `marketplace` module: new `vendor_member` and `vendor_document`, new vendor columns, and the link vendor ↔ stock_location. Migration and backfill.
  - Workflows: create vendor + owner, invite member, review document, change vendor status.
  - Routes: `GET/POST /vendors/me`, `GET/POST/DELETE /vendors/me/members[/:id]`, `GET/POST /vendors/me/documents`, `POST /admin/marketplace/vendors/:id/documents/:doc_id/verify`, and changed `POST /admin/marketplace/vendors/:id` (status with reason).
- **Storefront / vendor portal:** profile, team and documents pages (in the vendor portal app).
- **Admin extension:** vendor detail page.
- **Seed:** 15 vendors in every status, with members, documents and stock locations.
- **README:** vendor accounts and roles.
- **Touches authentication** (vendor actor) **and inventory** (stock locations). **design.md required.**

## Dependencies

- `establish-nexamart-platform-foundation`, `build-marketplace-catalog` (part 1, for the India region and the state codes).

## Out of Scope

- Real KYC providers, and payout bank account verification.
- Seller performance scorecards with automatic suspension (advanced).
- Vendor subscription plans.
