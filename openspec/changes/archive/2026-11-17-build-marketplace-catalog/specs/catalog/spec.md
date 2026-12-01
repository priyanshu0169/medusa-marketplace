## MODIFIED Requirements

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

## ADDED Requirements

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
