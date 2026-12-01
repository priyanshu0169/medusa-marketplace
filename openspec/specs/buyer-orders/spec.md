# buyer-orders Specification

## Purpose
Lets shoppers see their own order history and the status of each order, with one package per supplier described in shopper-friendly wording.

## Requirements

### Requirement: Order history
`GET /store/marketplace/orders` SHALL return the authenticated customer's most recent 50 parent orders, newest first, each with display id, date, currency, buyer total, routing status and per-supplier suborder references and statuses. `/orders` SHALL render them, or ask a signed-out visitor to sign in.

#### Scenario: Shopper with orders
- **WHEN** a signed-in shopper with orders opens `/orders`
- **THEN** each order shows "Order #<display_id>", "<n> of <m> packages confirmed", a status label and the total

#### Scenario: No orders
- **WHEN** the shopper has no orders
- **THEN** the page shows "No orders yet" with a link to the catalog

### Requirement: Order detail ownership
`GET /store/marketplace/orders/:id` SHALL return the order view only to the customer who placed it, and 404 to anyone else. `/orders/<id>` SHALL send signed-out visitors to sign in and back.

#### Scenario: Another shopper's order
- **WHEN** a customer requests an order id placed by someone else
- **THEN** the response is 404 "Order <id> not found"

### Requirement: Shopper-facing statuses
The storefront SHALL show suborder statuses as Confirmed (accepted), Waiting for seller (pending), Awaiting seller confirmation (needs_review) and Cancelled by seller (rejected), and the order status as Confirmed, Processing, Partially cancelled or Cancelled. Technical status names SHALL stay in the admin.

#### Scenario: Portal vendor has not decided
- **WHEN** an order contains a suborder still pending at a portal vendor
- **THEN** that package shows "Waiting for seller" and the order shows "Processing"

### Requirement: Live status refresh
The order page SHALL refresh itself every 5 seconds while any suborder is pending or needs review, and stop once every supplier has decided.

#### Scenario: Vendor accepts while the page is open
- **WHEN** the vendor accepts the pending suborder
- **THEN** within about 5 seconds the package shows "Confirmed" without a manual reload

### Requirement: Unknown order page
When the backend answers 404 for `/orders/<id>`, the storefront SHALL show "We couldn't find that order" with a link to `/orders`, inside the shop header and footer. The page SHALL be identical for nonexistent ids and for orders that belong to another customer.

#### Scenario: Nonexistent order id
- **WHEN** a signed-in shopper opens `/orders/order_doesnotexist`
- **THEN** the page shows "We couldn't find that order" and a link to My orders

#### Scenario: Another shopper's order
- **WHEN** a signed-in shopper opens the URL of an order placed by another customer
- **THEN** the page is the same "We couldn't find that order" page, revealing nothing about the order

#### Scenario: Backend contract for nonexistent orders
- **WHEN** a customer calls `GET /store/marketplace/orders/<nonexistent id>`
- **THEN** the response status is 404

### Requirement: Order page load failure
When loading an order fails for any reason other than 404, the order page SHALL show the shop-level error state with "Try again" instead of the not-found page.

#### Scenario: Backend error on order page
- **WHEN** the order request returns a 5xx error
- **THEN** the shopper sees the retryable error state, not "We couldn't find that order"

### Requirement: Order lines name the variant
`GET /store/marketplace/orders/:id` SHALL include, for each suborder item, the `variant_title` of the ordered variant (string, or null when unknown). This is an additive field. The order page SHALL show it after the product title with the same rule as the cart: a product's default single variant "Standard" is not labeled. Ownership rules SHALL be unchanged.

#### Scenario: Variant title in the order view
- **WHEN** the customer who ordered Size Medium × 2 of "Vinyl Exam Gloves, Box of 100" requests the order view
- **THEN** the Apex suborder's item has `variant_title` "Medium", `quantity` 2 and `line_total` 19.8

#### Scenario: Order confirmation shows the size
- **WHEN** that customer opens `/orders/<id>` after placing the order
- **THEN** the Apex package lists "Vinyl Exam Gloves, Box of 100 · Medium"

#### Scenario: Single-variant item unchanged
- **WHEN** an order contains "Nitrile Exam Gloves, Box of 100"
- **THEN** the order view returns `variant_title` "Standard" and the order page shows the product title without a variant label

#### Scenario: Another shopper's order
- **WHEN** a different customer requests that order id
- **THEN** the response is still 404 "Order <id> not found" and contains no items

### Requirement: Buyer views exclude internal economics
The buyer order view, returned by `GET /store/marketplace/orders/:id` and by `POST /store/marketplace/checkout`, SHALL NOT contain reference prices, commission rates, vendor payouts, marketplace fees, payout or fee totals, or a reconciliation block, at order, suborder or item level. The admin order view (`GET /admin/marketplace/orders/:order_id`) SHALL keep them.

#### Scenario: Buyer view of a Brightline order
- **WHEN** the customer who bought one Brightline item at $110.00 (reference $100) requests the order view
- **THEN** the Brightline suborder shows `subtotal` 110 and its item shows `unit_price` 110 and `line_total` 110, and neither has `vendor_payout`, `marketplace_fee`, `reference_price` or `commission_rate`; the response has no `reconciliation`

#### Scenario: Admin view of the same order
- **WHEN** an admin requests the same order through the admin marketplace API
- **THEN** the Brightline suborder shows `vendor_payout` 90 and `marketplace_fee` 20, and `reconciliation.reconciles` is true (payouts + fees = item total)

## Evidence
- History and ownership: `marketplace-checkout.spec.ts` covers the order view; `e2e/demo.spec.ts` (manual) covers the pages.
- Unknown order 404 contract: `marketplace-checkout.spec.ts` ("returns 404 for an order id that doesn't exist"). The not-found page for unknown and other shoppers' orders was checked manually (archived change `2026-11-03-improve-storefront-error-handling`, tasks 3.2 and 4.3).
- Status wording: verified by reading `storefront/src/lib/order-status.ts`.
- No economics in buyer views: `security.spec.ts` scans the order view, checkout response and history recursively; the admin view keeps them (archived change `2026-11-12-harden-authentication-and-access-control`).
- Variant title in the order view: `marketplace-checkout.spec.ts` ("order view names each item's variant": Medium, Standard, and 404 for another customer). The order page labels were checked manually (archived change `2026-11-03-add-product-detail-page`, task 5.2 and its Verification notes).

## Known Gaps
- No pagination beyond 50 orders; no cancellation, returns or refunds for shoppers.
- A non-404 backend error on `/orders/<id>` is handled by the shop-level error boundary but has not been exercised with a failing order request.
