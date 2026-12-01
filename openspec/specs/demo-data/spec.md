# demo-data Specification

## Purpose
The NexaMart India demo dataset: what the seed creates, how its data is labelled, how it stays repeatable and safe to rerun, and how the legacy USD demo is retired.

## Requirements

### Requirement: India demo dataset
`npm run seed:nexamart -- small|full` SHALL create the India dataset. Full: 15 vendors in the current statuses (10 active, 2 onboarding, 1 rejected, 2 suspended; the extended status machine comes with expand-vendor-management), 40 or more categories in three levels, 60 brands, 250 or more products with variants, attributes and images, and 500 customers. Small: the same structure with fewer products and customers.

#### Scenario: Full size
- **WHEN** the full seed runs on an empty database
- **THEN** the counts match, every product has a brand, a category, an owning vendor and an image, and every leaf category with products has its attributes filled for those products

#### Scenario: Statuses represented
- **WHEN** the full seed has run
- **THEN** products exist in every moderation status, some variants have stock 0 and some have 1–5

### Requirement: Realistic and labelled
Names, cities, states, phone numbers and GSTINs SHALL be Indian-formatted and fictional: emails use `example.in`, phone numbers use the +91 format, and GSTINs pass validation. Every seeded record SHALL carry `metadata.demo = true` and a stable `metadata.seed_key`.

#### Scenario: Seed keys
- **WHEN** any seeded vendor, product or customer is read
- **THEN** it has `metadata.demo` true and a non-empty `metadata.seed_key`

### Requirement: Repeatable and safe
Generation SHALL be deterministic from a fixed seed, so two runs produce the same data. Running again SHALL create nothing that already exists, matched by seed key, and SHALL complete what an interrupted run left out. The seed SHALL refuse to run when `NODE_ENV=production`, and SHALL apply the demo-password policy for logins.

#### Scenario: Second run
- **WHEN** the seed runs twice
- **THEN** the second run reports 0 created for every kind, and the counts are unchanged

#### Scenario: Production refused
- **WHEN** the seed runs with `NODE_ENV=production`
- **THEN** it exits with an error before writing anything

### Requirement: USD demo retirement
`retire:usd` SHALL unpublish the legacy USD demo products (recording each previous status), deactivate their offers, mark them and the USD region retired, and make India the default region. It SHALL NOT delete products, orders or customers. `retire:usd -- undo` SHALL restore the previous statuses and offers and clear the marks. Running either again SHALL change nothing.

#### Scenario: Retire on a database with both datasets
- **WHEN** the script runs on a database seeded with the legacy and the India data
- **THEN** no legacy product is listed in the store, all orders still exist, and the bootstrap region is India

#### Scenario: Undo
- **WHEN** `retire:usd -- undo` runs after a retirement
- **THEN** every legacy product has the status it had before, its offers are active again, no retirement mark remains, and products that were not published stay unpublished
