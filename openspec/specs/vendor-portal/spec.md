# vendor-portal Specification

## Purpose
Gives each vendor a separate login (custom "vendor" actor) to see only its own suborders, accept or reject them against Medusa inventory, and manage its product catalog.

## Requirements

### Requirement: Vendor authentication and isolation
`/vendors/me/*` SHALL require a vendor bearer token and act only on that vendor's data. A suborder of another vendor SHALL be reported as not found (404). Customer tokens SHALL be refused.

#### Scenario: Buyer token on vendor API
- **WHEN** a customer token calls `GET /vendors/me/suborders`
- **THEN** the request is refused as unauthorized

#### Scenario: Another vendor's suborder
- **WHEN** a vendor posts a decision for another vendor's suborder id
- **THEN** the response is 404 and the suborder is unchanged

### Requirement: Order inbox
`GET /vendors/me/suborders` SHALL list the vendor's latest 100 suborders, newest first, with ship-to address, per-line quantity, vendor payout and current stock, `can_accept`, and any stock shortages.

#### Scenario: Short stock shown
- **WHEN** a pending suborder orders 6 units of a SKU with 5 in stock
- **THEN** `can_accept` is false and `shortages` lists that SKU with ordered 6 and in_stock 5

### Requirement: Accept against stock
Accepting SHALL be allowed only for a `pending` portal suborder whose every line is covered by stock; it SHALL release the checkout reservation, deduct the stock, assign a vendor order id starting `VP-`, and refresh the parent status. A line without an inventory record SHALL count as short.

#### Scenario: Accept with enough stock
- **WHEN** the vendor accepts a suborder of 3 units with 40 in stock
- **THEN** the suborder is `accepted`, stock becomes 37 and the reservation is consumed

### Requirement: Reject with reason
Rejecting SHALL require a reason of at least 3 characters, release the checkout reservation, leave stock unchanged and record the reason.

#### Scenario: Reject without reason
- **WHEN** the vendor rejects without a reason
- **THEN** the request fails validation and the suborder stays `pending`

### Requirement: Vendor catalog editing
An `active` or `onboarding` vendor SHALL list its own products and edit their title, description, INR price and stock. An offer id that isn't the vendor's SHALL return 404. A `rejected` or `suspended` vendor SHALL get 400 "Vendor is <status>; the catalog is locked". A price change SHALL set the buyer price to exactly that price. A title change on an approved product SHALL send it back to moderation.

#### Scenario: Another vendor's product
- **WHEN** a vendor edits an offer id that belongs to another vendor
- **THEN** the response is 404 and nothing changes

#### Scenario: Price change
- **WHEN** a vendor changes a product's price to ₹1,250
- **THEN** the product's calculated price becomes 1250 and its moderation status is unchanged

#### Scenario: Suspended vendor edits
- **WHEN** a suspended vendor tries to edit a product
- **THEN** the request fails with "Vendor is suspended; the catalog is locked" and nothing changes

## Evidence
- HTTP: `marketplace-checkout.spec.ts` (accept 40 → 37 with reservation consumed, short stock blocks accept, reject needs a reason and releases the reservation, vendor isolation, buyer tokens refused).
- Unit: `vendor-portal.unit.spec.ts` (stock-shortage rule).

## Known Gaps
- One login per vendor; no team members, password reset or notifications.
- No fulfilment, shipping or cancellation after acceptance; no SLA or expiry for pending suborders.
- If accepting fails after reservations were released, stock is restored but reservations are not recreated.
- Concurrent decisions on the same suborder are not explicitly guarded by a lock.
- Product edits are not locked for `rejected` or `suspended` vendors (only adding products is).
