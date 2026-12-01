# Portfolio descriptions

Ready-to-use descriptions of NexaMart. They describe only what's implemented; Phase 2 is labelled as in progress.

## Short description

NexaMart is a full-stack multi-vendor marketplace built with MedusaJS 2, Next.js 16, PostgreSQL and Redis. One
mixed-vendor cart becomes a single order that's split into per-vendor suborders, routed through pluggable vendor
integrations with idempotent retries. Vendors onboard themselves, upload catalogs and accept or reject orders against
real inventory, while admins moderate products and verify business buyers. It's configured for the Indian market with
INR pricing, simulated GST, GSTIN validation and cash on delivery, and is built spec-first with OpenSpec.

## Resume version

**NexaMart: Multi-Vendor Marketplace Platform** · TypeScript, MedusaJS, Next.js, PostgreSQL, Redis, Docker

- Built a multi-vendor order pipeline on MedusaJS that splits each checkout into per-vendor suborders, routes them
  through a pluggable adapter registry, and uses idempotency keys and a "retry safely" lookup to prevent duplicate
  vendor orders.
- Implemented vendor onboarding, CSV catalog upload, product moderation with re-review rules, and per-vendor stock
  locations with reservation-based accept/reject, isolating each vendor's data at the API layer.
- Added India-market commerce: INR pricing, simulated GST slabs by category, GSTIN-validated business-buyer
  verification, and cash-on-delivery and invoice payment providers with server-side payment rules.
- Hardened authentication and APIs with separate customer and vendor actor types, Redis-backed rate limiting and
  lockout, server-verified PayPal sandbox captures, and responses that never expose internal commission data.
- Delivered the work through OpenSpec proposals, specs and tasks, with Jest unit and HTTP integration suites,
  Playwright end-to-end tests, Docker Compose infrastructure and GitHub Actions CI.

## GitHub version

Full-stack multi-vendor marketplace built with MedusaJS, Next.js, PostgreSQL and Redis. Includes vendor management,
product moderation, business verification and India-focused commerce workflows. Production-oriented and under active
development: Phases 0–1 are implemented and tested, and the customer storefront (Phase 2) is in progress.

## LinkedIn version

I've been building NexaMart, a multi-vendor marketplace platform on MedusaJS and Next.js, as a production-oriented
portfolio project.

The core problem is marketplace order handling: a shopper buys from several sellers in one checkout, and the platform
splits that order per vendor, routes each part to the vendor's integration, and recovers safely from timeouts without
creating duplicate orders. Around that, I built vendor onboarding and a vendor portal for catalogs and orders, product
moderation, per-vendor inventory, business-buyer verification with GSTIN validation, and India-specific commerce
(INR, simulated GST, cash on delivery).

On the engineering side: PostgreSQL and Redis, Docker Compose for local infrastructure, Redis-backed rate limiting,
server-side payment verification, unit, HTTP integration and Playwright tests, GitHub Actions CI, and spec-driven
development with OpenSpec. It's not production-ready yet. Next up are the customer storefront, fulfilment and
returns, and vendor payouts.

## Technical highlights

| Area | What was built |
|---|---|
| Marketplace architecture | Parent order = Medusa's native order; custom suborders with price, commission and payout snapshots that always reconcile |
| Multi-vendor commerce | Vendor grouping at checkout, adapter registry, idempotent submission, safe retry, parent status rules |
| Vendor isolation | Custom `vendor` auth actor; every vendor route scoped to the authenticated vendor, 404 for others' records |
| Authentication and authorization | Customer, vendor and admin actors; HTTP-only session cookies; channel scoping by publishable key |
| Product moderation | Pending-until-approved products, re-review on material changes, conflict-safe concurrent decisions |
| Business verification | GSTIN format, state-code and checksum validation; customer-group-based payment rules |
| API workflows | Medusa workflows for checkout split, routing, onboarding, moderation and verification; Zod-validated custom routes |
| Data and infrastructure | PostgreSQL 17 (including full-text and trigram search), Redis 7.4 for events, workflows, locks, cache, sessions and rate limits; Docker Compose |
| Testing | 126 backend unit tests, HTTP integration suites against a real database, storefront unit tests, Playwright journeys |
| Process | OpenSpec proposals, specs with test evidence and known gaps, tasks and archived changes |
