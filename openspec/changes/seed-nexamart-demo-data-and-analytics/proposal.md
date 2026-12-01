# Proposal: Seed NexaMart demo data

> Status: **approved scope, revision 2**. Part 1 runs in Phase 1 (catalog, vendors, customers, content pages), part 2 in Phase 6 (order history at scale).
> Specs, design and tasks are written at the start of Phase 1, against the specs archived by the earlier phases.
> Volumes and rules: `docs/DATABASE_DESIGN.md` §6.
>
> **Moved (Phase 1):** part 1 (catalog, vendors, customers, business applications) is specified and built in `build-marketplace-catalog` (capability `demo-data`). It uses a curated dataset and a mulberry32 generator instead of Faker, which isn't installed. Part 2 (orders, reviews, analytics) stays here for Phase 6.

## Why

The PoC has 4 vendors, 11 products and 3 buyers, in USD and US medical supplies. Dashboards, search, reviews, payouts and the AI assistant
can't be shown or tested meaningfully on that. NexaMart needs a large, realistic, consistent Indian dataset that is safe to rerun.

## What Changes

- **New `npm run seed:nexamart` command** with options `--size small|full` and `--only <parts>`.
  - Deterministic: fixed Faker seed with the `en_IN` locale.
  - Idempotent: upsert by `metadata.seed_key`, so a rerun adds nothing new and repairs partial runs.
  - Prints progress and a summary.
- **Full size:**
  - 15 vendors in every status, with members, documents and stock locations.
  - 40+ categories (HSN/GST), 60 brands, and 250+ products with variants, attributes, generated images and every moderation state, including low and out-of-stock.
  - 600+ inventory levels, 500 customers with Indian names, addresses across 20 states and +91 phone formats, and 200 pincodes.
  - 1,200+ orders over 180 days. States: pending, confirmed, processing, shipped, delivered, cancelled, return requested, refund pending, refunded and payment failed.
  - 100+ reviews, 100+ promotions, 50+ returns, 100+ payouts and 100+ support tickets.
  - 6 months of analytics events, so the conversion rate can be computed.
- **Real workflows build the orders** (cart, complete, split, fulfil, deliver or return), so relationships, reservations, ledger entries and commission lines are valid.
  - Afterwards one documented, demo-only SQL step backdates `created_at` on orders, suborders, events and ledger rows.
- **Laptops with filterable attributes:** the electronics category includes laptops with RAM, storage and screen attributes across ₹35k–₹1.2L. That makes "laptop under ₹70,000 with 16 GB RAM" answerable by search filters now, and by the future chatbot later.
- **Policies and FAQs** seeded as `content_page` records: shipping, returns, refunds, cancellation, payments, privacy, grievance officer (demo), and 20+ FAQs.
- **Demo data is labelled:**
  - Emails use `@example.in`, phone numbers come from a reserved fictional pattern, and every record has `metadata.demo = true`.
  - Documented demo passwords are used only on local databases (Phase 0, `demo-mode` spec).
- **The PoC seed is kept** until this replaces it in README. Tests use their own fixtures, not the demo seed.

## Capabilities

### New Capabilities
- `demo-data`: seed command, volumes, idempotency and labelling rules.

### Modified Capabilities
- None.

## Impact

- **Actors:** none at runtime; seeded data exists for every actor.
- **Backend:** new scripts under `src/scripts/nexamart/`; no schema changes of its own (it uses the models from the other changes).
- **Storefront, vendor portal, admin extension:** not affected.
- **README and `docs/LOCAL_DEVELOPMENT_PLAN.md`:** seed commands and timing.
- **Touches checkout, payment** (COD and test providers only), **routing and inventory** through their workflows. **design.md required.**

## Dependencies

- Part 1: `build-marketplace-catalog`, `expand-vendor-management` (part 1).
- Part 2: `add-vendor-fulfilment-and-returns`, `add-commission-rules-and-payouts`, `rebuild-customer-storefront` (reviews, promotions), `build-admin-operations-dashboard` (events, tickets).

## Out of Scope

- Real personal data of any kind.
- Licensed product photography.
- Production seeding: the seed refuses to run when `NODE_ENV=production`.
