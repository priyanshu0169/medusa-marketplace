# product-moderation Specification

## Purpose
How vendor products are reviewed before they are sold: moderation states, admin decisions, vendor resubmission, re-review after material edits, and the link between moderation and Medusa's product status.

## Requirements

### Requirement: Moderation states
Every vendor product SHALL have one moderation record with status `draft`, `pending`, `approved`, `rejected` or `changes_requested`, the reason of the last decision, and submission and review times. Medusa's product status SHALL follow it: `pending` → proposed, `approved` → published, `rejected` → rejected, otherwise draft. Only approved products SHALL be visible in the store.

#### Scenario: Pending product invisible
- **WHEN** an active vendor creates a product
- **THEN** its moderation status is `pending`, its product status is proposed, and the Store API doesn't list it

#### Scenario: Approved product visible
- **WHEN** an admin approves it
- **THEN** its product status is published and it is listed in the channels it belongs to

### Requirement: Admin moderation
`GET /admin/marketplace/products/moderation?status=` SHALL list moderation records with product title, vendor and category, oldest submission first. `POST /admin/marketplace/products/:id/moderation` with `{decision: approve | reject | request_changes, reason?}` SHALL apply to a `pending` record only; `reject` and `request_changes` SHALL require a reason of at least 3 characters.

#### Scenario: Reject with reason
- **WHEN** an admin rejects a pending product with reason "Images missing"
- **THEN** the record is `rejected` with that reason and the product stays invisible

#### Scenario: Decision on a non-pending product
- **WHEN** an admin approves a product that is already approved
- **THEN** the response is 409 and nothing changes

### Requirement: Vendor resubmission
A vendor SHALL resubmit a `draft`, `rejected` or `changes_requested` product with `POST /vendors/me/products/:offer_id/submit`, which sets it to `pending`. A product of another vendor SHALL answer 404.

#### Scenario: Resubmit after changes requested
- **WHEN** a vendor edits a product with `changes_requested` and submits it
- **THEN** its status is `pending` and it appears in the admin queue

### Requirement: Edits to approved products
Editing the title, category, brand, attributes or images of an approved product SHALL set it back to `pending`, so it leaves the store until approved again. Editing price, stock or description SHALL NOT change its moderation status.

#### Scenario: Title change
- **WHEN** a vendor changes the title of an approved product
- **THEN** its moderation status is `pending` and it is no longer listed in the store

#### Scenario: Price change
- **WHEN** a vendor changes the price of an approved product
- **THEN** it stays approved and listed with the new price

### Requirement: Application approval approves its products
When an admin approves a vendor application, the vendor's `pending` products SHALL be approved with it. When an application is rejected, they SHALL stay pending and invisible.

#### Scenario: Approve an application
- **WHEN** an admin approves a vendor whose two uploaded products are pending
- **THEN** both products are approved and listed in the store
