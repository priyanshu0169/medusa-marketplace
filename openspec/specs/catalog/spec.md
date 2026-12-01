# catalog Specification

## Purpose
Unified product catalog across vendors: lists sellable products of the active sales channel with their vendor attribution and server-calculated price, and lets shoppers filter by supplier.

## Requirements

### Requirement: Vendor offer mapping endpoint
The backend SHALL expose `GET /store/marketplace/offers`, returning for each active offer of an `active` vendor the `variant_id`, `vendor_sku` and `vendor` (id, code, name, integration_type). It SHALL NOT return reference prices, commission rates or adapter configuration.

#### Scenario: Inactive vendor hidden
- **WHEN** a vendor's status is `onboarding`, `rejected` or `suspended`
- **THEN** none of its offers appear in the response

#### Scenario: No internal pricing data
- **WHEN** any client calls the endpoint
- **THEN** no offer contains `reference_price` or `commission_rate`

### Requirement: Channel-scoped catalog listing
The catalog page (`/`) SHALL list published products visible to the active channel's publishable key, showing for each the title, description, supplier name and the calculated price for the region. A product SHALL be shown when at least one of its variants is sellable: it has an offer from the offers endpoint and a calculated price for the region.

#### Scenario: Consumer channel sees fewer products
- **WHEN** the shopper browses the catalog with the Consumer channel, and then with the Business channel
- **THEN** Consumer lists "Vinyl Exam Gloves, Box of 100" but not the Business-only "Exam Room Step Stool", and Business lists both

#### Scenario: Product without an active offer
- **WHEN** none of a published product's variants has an active offer from an active vendor
- **THEN** the product is not listed

#### Scenario: Only a later variant is sellable
- **WHEN** a product's first variant has no active offer but another variant does
- **THEN** the product is listed with that variant's price and supplier

#### Scenario: Variant without a price
- **WHEN** a product's only variant with an active offer has no price for the region
- **THEN** the product is not listed, and no "$0.00" price is shown anywhere

### Requirement: Supplier filter
The catalog SHALL offer one filter chip per supplier that has listed products, plus "All suppliers"; `/?vendor=<code>` SHALL list only that supplier's products and show the result count.

#### Scenario: Filter by supplier
- **WHEN** the shopper opens `/?vendor=<code>` for a supplier with listed products
- **THEN** every listed card shows "Sold by <that supplier>" and the result count matches the number of cards

#### Scenario: Filter with no matches
- **WHEN** the filter matches no products
- **THEN** the page shows "No products match this filter."

### Requirement: Browsing is open, buying needs an account
Anonymous shoppers SHALL be able to browse the catalog and product pages. Adding to cart while signed out SHALL send the shopper to sign in and then return them to the page they were on.

#### Scenario: Add to cart while signed out
- **WHEN** a signed-out shopper presses Add to cart on `/?vendor=<code>`
- **THEN** they are sent to `/login` with `returnTo` set to `/?vendor=<code>`

#### Scenario: Add to cart on a product page while signed out
- **WHEN** a signed-out shopper selects a variant on `/products/<handle>` and presses Add to cart
- **THEN** they are sent to `/login` with `returnTo` set to `/products/<handle>?variant=<selected variant id>`, and after signing in the same variant is selected and nothing has been added yet

### Requirement: Catalog load failure state
When the storefront bootstrap succeeds but loading products or vendor offers fails, the catalog SHALL show an error state inside the normal shop header and footer, saying "We couldn't load the products" with a "Try again" action. It SHALL NOT show a partially filtered catalog or an empty "No products match" message.

#### Scenario: Offers request fails
- **WHEN** `GET /store/marketplace/offers` returns a 5xx error while the bootstrap succeeds
- **THEN** the shop header is shown with the message "We couldn't load the products" and a "Try again" button, and no product cards are rendered

#### Scenario: Retry succeeds
- **WHEN** the failing request succeeds again and the shopper presses "Try again"
- **THEN** the catalog renders its product cards

### Requirement: Catalog cards open the product page
Each catalog card SHALL link to its product's detail page. A product with more than one sellable variant SHALL show "From" with its lowest variant price and a "Choose options" button that opens the product page, instead of Add to cart. A product with one sellable variant SHALL keep the Add to cart button and quantity stepper. When a supplier filter is active, the card's price and supplier SHALL come only from that supplier's sellable variants.

#### Scenario: Card opens the product page
- **WHEN** the shopper clicks a card's title or image tile
- **THEN** the product page `/products/<handle>` for that product opens

#### Scenario: Multi-variant card
- **WHEN** the Business catalog shows "Vinyl Exam Gloves, Box of 100" (variants at $9.90, $9.90 and $11.00)
- **THEN** its card shows "From $9.90" and a "Choose options" button, and has no Add to cart button

#### Scenario: Single-variant card unchanged
- **WHEN** the catalog shows a product with exactly one sellable variant
- **THEN** its card shows that variant's price and the Add to cart button with a quantity stepper, as before

#### Scenario: Supplier filter on a product with several suppliers
- **WHEN** a product has sellable variants from vendors A and B and the shopper opens `/?vendor=<B's code>`
- **THEN** the card shows "Sold by <B>" and the price of B's variant (or "From" the lowest of B's variants)

### Requirement: Product detail page
The storefront SHALL show a page at `/products/<handle>` for each product listed in the active channel. It SHALL show the product title, description, the product's thumbnail (falling back to its first image) or, when it has neither, the same coloured initials tile as the catalog card, and for the selected variant its price for the region and its supplier ("Sold by <vendor name>"). The browser title SHALL include the product title.

#### Scenario: Open a product
- **WHEN** a shopper opens `/products/nitrile-exam-gloves-box-of-100` in the Business channel
- **THEN** the page shows "Nitrile Exam Gloves, Box of 100", its description, the initials tile, "$13.20" and "Sold by Apex Clinical Supply"

#### Scenario: Price comes from Medusa
- **WHEN** the product page shows a variant's price
- **THEN** it equals that variant's calculated price for the region returned by the Store API, and no price is accepted from the URL

### Requirement: Product page not found
The product page SHALL show "We couldn't find that product" with a link back to the catalog when the handle is unknown, when the product is not in the active channel, or when none of its variants is sellable (an active offer from an active vendor and a price for the region). The page SHALL look the same in all three cases, so it doesn't reveal which products exist in other channels.

#### Scenario: Unknown handle
- **WHEN** a shopper opens `/products/does-not-exist`
- **THEN** the not-found message and a link to the catalog are shown

#### Scenario: Product from another channel
- **WHEN** a shopper in the Consumer channel opens the handle of a Business-only product (for example `/products/wall-mounted-supply-cabinet`)
- **THEN** the same not-found page is shown as for an unknown handle

#### Scenario: Supplier suspended
- **WHEN** an admin suspends a vendor and a shopper opens the page of a product whose only sellable variants belong to that vendor
- **THEN** the not-found page is shown and no Add to cart button is rendered

### Requirement: Variant selection
When a product has more than one variant, the product page SHALL show one group of choices per product option (for example "Size: Small / Medium / Large"). Selecting a choice SHALL update the price, supplier and stock display for the matching variant without reloading the page. Variants that aren't sellable (no active offer from an active vendor, or no price for the region) SHALL be shown as unavailable and SHALL NOT be selectable. A product with one variant SHALL show no option choices.

#### Scenario: Change size
- **WHEN** a shopper on "Vinyl Exam Gloves, Box of 100" changes Size from Small to Large
- **THEN** the price changes from "$9.90" to "$11.00" without a full page reload

#### Scenario: Default selection
- **WHEN** a shopper opens a multi-variant product page without a `variant` parameter
- **THEN** the first variant that can be bought now (sellable, and not out of stock where stock is enforced) is selected; if none can, the first sellable variant is selected

#### Scenario: Variant without an offer
- **WHEN** one variant of a product has no active offer
- **THEN** its choice is shown as unavailable, can't be selected, and the other variants can still be bought

#### Scenario: Single-variant product
- **WHEN** a shopper opens a product with one variant
- **THEN** no option choices are shown and that variant is the one added to the cart

### Requirement: Variant in the URL
The product page SHALL keep the selected variant in the URL as `?variant=<variant id>`, replacing the current history entry when the selection changes. A `variant` that belongs to the product and is sellable SHALL be selected. Any other value SHALL fall back to the default selection with the notice "That option isn't available. Showing <variant title> instead.", which SHALL NOT repeat the requested value.

#### Scenario: Shared link
- **WHEN** a shopper opens `/products/vinyl-exam-gloves-box-of-100?variant=<Medium variant id>`
- **THEN** Size Medium is selected and its price is shown

#### Scenario: Invalid variant
- **WHEN** a shopper opens `/products/vinyl-exam-gloves-box-of-100?variant=variant_doesnotexist`
- **THEN** the default variant is selected and the "That option isn't available" notice names it

#### Scenario: Requested value is not echoed
- **WHEN** a shopper opens a product page with `?variant=<script>alert(1)</script>`
- **THEN** the fallback notice names the default variant, and neither the requested value nor any part of it appears on the page

#### Scenario: Selection updates the URL
- **WHEN** a shopper selects Size Large
- **THEN** the address bar shows `?variant=<Large variant id>` and pressing the browser's Back button does not step back through earlier selections

### Requirement: Product page stock display
The product page SHALL show the selected variant's availability: "In stock" when it has more than 10 available or its stock isn't tracked, "Only N left" when 1 to 10 are available, and "Out of stock" at 0 or fewer. When the supplier does not accept backorders, "Out of stock" SHALL disable Add to cart and the quantity SHALL NOT exceed the available stock. When the supplier accepts backorders, nothing is blocked and 0 or fewer shows "Supplier confirms availability".

#### Scenario: Low stock
- **WHEN** a shopper selects Size Medium of "Vinyl Exam Gloves, Box of 100" (6 available)
- **THEN** "Only 6 left" is shown and the quantity can't be raised above 6

#### Scenario: Out of stock
- **WHEN** a shopper selects Size Large of "Vinyl Exam Gloves, Box of 100" (0 available, supplier doesn't accept backorders)
- **THEN** "Out of stock" is shown and Add to cart is disabled

#### Scenario: Supplier that confirms stock
- **WHEN** a shopper opens "Non-Slip Exercise Mat" (Cedar, a vendor-portal supplier that accepts backorders, 5 available)
- **THEN** "Only 5 left" is shown, and a quantity above 5 can still be added because Cedar confirms stock when it accepts the order

#### Scenario: Stock changed after the page loaded
- **WHEN** stock runs out after the page loaded and the shopper presses Add to cart
- **THEN** the backend's refusal is shown as an error notification and the cart badge returns to its previous count

### Requirement: Product page quantity limits
The quantity chosen on the product page SHALL be at least 1 and at most 99 per add, and at most the available stock when the supplier does not accept backorders. When more than 99 are available, the page SHALL NOT send the exact available quantity to the browser; it sends only the availability label and the quantity limit of 99.

#### Scenario: Cap at available stock
- **WHEN** a shopper selects Size Medium of "Vinyl Exam Gloves, Box of 100" (6 available) and types 50 into the quantity field
- **THEN** the quantity becomes 6

#### Scenario: Cap at 99
- **WHEN** a shopper selects Size Small (stock far above 99) and types 500
- **THEN** the quantity becomes 99

#### Scenario: No exact stock in the page
- **WHEN** a shopper opens Size Small of "Vinyl Exam Gloves, Box of 100", whose supplier has 1,000,000 in stock
- **THEN** the page shows "In stock", and neither the rendered HTML nor the data sent to the browser contains the number 1000000

### Requirement: Add the selected variant to the cart
Add to cart on the product page SHALL add the selected variant with the chosen quantity (at least 1), with the same feedback as the catalog: the header badge updates immediately, a "View cart" notification appears on success, and the badge rolls back with an error message on failure. Only the variant id and quantity SHALL be sent; Medusa prices the line.

#### Scenario: Add a chosen size
- **WHEN** a signed-in Business shopper selects Size Medium, sets quantity 2 and presses Add to cart
- **THEN** the cart contains a "Vinyl Exam Gloves, Box of 100" line for the Medium variant with quantity 2 and a total of $19.80

#### Scenario: Allocation reconciles
- **WHEN** that cart's allocation is calculated (Medium reference price $9.00, Apex commission 10%)
- **THEN** the line allocates $16.20 to the vendor and $3.60 to the marketplace, which add up exactly to the $19.80 line total

#### Scenario: Two sizes, one supplier
- **WHEN** a shopper buys Size Small and Size Medium of the same product and places the order
- **THEN** the order has one Apex suborder containing both lines

### Requirement: Product page loading and error states
While the product page loads, the storefront SHALL show a skeleton of the page inside the shop header and footer. When loading the product or the vendor offers fails, the shop-level error state SHALL be shown with "Try again", and no partial product information or Add to cart button SHALL be rendered.

#### Scenario: Slow backend
- **WHEN** the product request takes a few seconds
- **THEN** the shop header and a product-page skeleton are visible until the page renders

#### Scenario: Offers request fails
- **WHEN** `GET /store/marketplace/offers` returns a 5xx error while a shopper opens a product page
- **THEN** the shop-level error state with "Try again" is shown, and no price or Add to cart button is rendered

### Requirement: Seeded multi-variant demo products
The legacy test fixture (`npm run seed:legacy`, used by the HTTP tests) SHALL include products with several variants, each with its own SKU, vendor offer, reference price, buyer price and stock. An existing database SHALL be able to receive them without a reset. Rerunning SHALL NOT create duplicates and SHALL complete any offer, offer link or stock level that an interrupted run left out.

#### Scenario: Seeded products
- **WHEN** the legacy fixture runs on an empty database
- **THEN** "Vinyl Exam Gloves, Box of 100" (Apex; Size Small / Medium / Large at $9.90 / $9.90 / $11.00; Medium 6 available, Large 0; Business and Consumer) and "Exam Room Step Stool" (Brightline; One step / Two steps at $44.00 / $60.50; Business only) exist with those variants

#### Scenario: Offers per variant
- **WHEN** `GET /store/marketplace/offers` is called on the seeded database
- **THEN** each of the five new variants appears once, with its own `vendor_sku` and the vendor that sells it

#### Scenario: Added to an existing database
- **WHEN** the one-off script runs against a database seeded before this change, and then runs again
- **THEN** the two products exist once each with all their variants, and the second run reports that nothing was added

#### Scenario: Interrupted run
- **WHEN** a new product exists but one of its variants has no vendor offer link (for example after a failed run), and the script runs again
- **THEN** the missing offer and link are created, the run reports what it repaired, and no product or variant is duplicated

### Requirement: One stock pool across channels
Each variant SHALL have a single inventory item with one level at its vendor's stock location, and that location SHALL serve both sales channels. Availability SHALL therefore be the same in both channels, and a sale in one SHALL reduce what the other shows.

#### Scenario: Purchase in Consumer reduces Business availability
- **WHEN** a product sold in both channels has 5 in stock and a Consumer order reserves 2
- **THEN** the variant's available quantity read with the Business publishable key is 3

### Requirement: Vendor ownership of products
Every vendor product SHALL be linked to exactly one owning vendor through a module link, and every vendor SHALL have one stock location. Existing products and vendors SHALL be backfilled by a repeatable script.

#### Scenario: Backfill
- **WHEN** the backfill runs on a database seeded before this change
- **THEN** every product with a vendor offer has an owner link to that offer's vendor, every vendor has a stock location, and a second run changes nothing

## Evidence
- Unified catalog and channel scoping: exercised by `e2e/demo.spec.ts` (manual).
- Offers filtering by vendor status: covered indirectly by the onboarding test in `backend/integration-tests/http/marketplace-checkout.spec.ts` (products hidden until approval).
- Sellable variants, stock labels and quantity limits, variant selection, option grouping and order, and catalog card variants: `storefront/src/lib/product.test.ts` (`npm test`).
- Seeded multi-variant products (offers, prices and stock per variant) and the repair script: `marketplace-checkout.spec.ts`. Two sizes from one vendor in one suborder: `group-by-vendor.unit.spec.ts`.
- Product page, picker, URL selection, stock caps, sign-in return, not-found cases and channel listing: manual browser checks and `e2e/demo.spec.ts` step 11, recorded in the archived change `2026-11-03-add-product-detail-page` (tasks 3.x–4.x and its Verification notes, including "Stock changed after the page loaded").
- Catalog and product-page load-failure states: exercised with a failing offers request (archived change `2026-11-03-add-product-detail-page`, task 6.4 b).

## Known Gaps
- No collections, categories, search or pagination (first 100 products).
- No product images in the demo data, and no image upload or CSV image column; cards and product pages fall back to the initials tile.
- Vendor CSV uploads and the vendor portal product list still create and show one variant per product.
- The public Store API and the offers endpoint still return exact stock (when requested) and other channels' variant ids; the product page doesn't repeat them.
