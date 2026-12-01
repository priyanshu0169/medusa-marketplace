# cart Specification

## Purpose
Signed-in shoppers keep one native Medusa cart per sales channel, priced by Medusa, and can add, change and remove lines before checkout.

## Requirements

### Requirement: Cart per channel and shopper
The storefront SHALL keep one cart id per channel in an HTTP-only cookie, used only while a customer is signed in. A missing, unknown or already-completed cart SHALL be replaced by a new cart in the store's region, carrying the shopper's email and the tenant and channel in metadata.

#### Scenario: First add to cart
- **WHEN** a signed-in shopper with no cart adds a product
- **THEN** a new cart is created in the region and its id is stored for the active channel

#### Scenario: Cart already checked out
- **WHEN** the stored cart has `completed_at` set and the shopper adds a product
- **THEN** a new cart is created and used

### Requirement: Server-side pricing
Adding a line SHALL send only `variant_id` and a quantity of at least 1; unit prices and totals SHALL come from Medusa.

#### Scenario: Price tampering not possible
- **WHEN** a shopper adds a product
- **THEN** the line's `unit_price` equals the variant's calculated price, regardless of client input

### Requirement: Add to cart feedback
Add to cart SHALL update the header badge without a page reload, show a notification with a "View cart" link on success, and roll the badge back with an error message on failure.

#### Scenario: Add fails
- **WHEN** the backend refuses the add
- **THEN** the badge returns to its previous count and the error is shown

### Requirement: Change and remove lines
On `/cart` the shopper SHALL be able to change a line's quantity or remove it; quantity 0 SHALL remove the line, and totals SHALL be recalculated by Medusa.

#### Scenario: Remove a line
- **WHEN** the shopper sets a line's quantity to 0
- **THEN** the line is deleted and the cart total no longer includes it

### Requirement: Unroutable lines block checkout
The cart page SHALL ask `GET /store/marketplace/carts/:id/allocation` for problems. When any line cannot be routed to an active vendor, the page SHALL show "Some items are no longer available. Remove them to continue." and SHALL NOT offer checkout.

#### Scenario: Vendor suspended after add
- **WHEN** a cart contains a line from a vendor that was suspended after the line was added
- **THEN** the allocation response lists a problem and the cart shows the unavailable-items notice

### Requirement: Allocation endpoint ownership
`GET /store/marketplace/carts/:id/allocation` SHALL require a customer token and SHALL return 404 for a cart that belongs to another customer.

#### Scenario: Another shopper's cart
- **WHEN** a customer requests allocation for a cart they don't own
- **THEN** the response is 404 "Cart <id> not found"

### Requirement: Cart lines name the variant
Each line on `/cart` SHALL show its variant title after the product title (for example "Vinyl Exam Gloves, Box of 100 · Medium"), so lines for different variants of one product are distinguishable. A line whose variant is a product's default single variant, titled "Standard", SHALL show only the product title.

#### Scenario: Two sizes of one product
- **WHEN** a signed-in shopper has Size Small × 1 ($9.90) and Size Medium × 2 ($19.80) of "Vinyl Exam Gloves, Box of 100" in the cart
- **THEN** the cart shows two lines, labeled "· Small" and "· Medium", with line totals $9.90 and $19.80 and a cart total that includes both ($29.70 for these two lines)

#### Scenario: Single-variant product
- **WHEN** the cart contains "Nitrile Exam Gloves, Box of 100" (single variant "Standard")
- **THEN** its line shows "Nitrile Exam Gloves, Box of 100" with no variant label, as before

### Requirement: Allocation excludes internal economics
`GET /store/marketplace/carts/:id/allocation` SHALL return `currency_code`, `problems`, and per vendor group only the vendor code and name plus lines with line item id, product title, vendor SKU, quantity, unit price and line total. It SHALL NOT return vendor payouts, marketplace fees or allocation totals. Ownership rules SHALL be unchanged.

#### Scenario: Mixed-vendor cart preview
- **WHEN** the owner of a cart with Apex, Brightline and Cedar lines requests the allocation
- **THEN** the groups are apex, brightline and cedar in that order, each line has `line_total` (for example 110 for one Brightline stool), and no group, line or top-level field contains `vendor_payout`, `marketplace_fee` or `totals`

#### Scenario: Another shopper's cart
- **WHEN** a customer requests allocation for a cart they don't own
- **THEN** the response is still 404 "Cart <id> not found"

## Evidence
- Server-side pricing and grouping: `group-by-vendor.unit.spec.ts`, `pricing.unit.spec.ts`; the HTTP test builds carts through the Store API.
- Add/update/remove UX: `e2e/demo.spec.ts` (manual) and code reading of `storefront/src/app/actions.ts`.
- Allocation without economics and its ownership (404): `security.spec.ts` (archived change `2026-11-12-harden-authentication-and-access-control`).
- Variant labels on cart lines: `e2e/demo.spec.ts` step 11 (a "Medium" line totalling $19.80) and a manual check of Small, Medium and an unlabeled single-variant line (archived change `2026-11-03-add-product-detail-page`, task 5.1). The label rule is covered by `storefront/src/lib/product.test.ts`.

## Known Gaps
- Signed-out shoppers have no cart (no guest checkout), and the cart is not merged when signing in.
