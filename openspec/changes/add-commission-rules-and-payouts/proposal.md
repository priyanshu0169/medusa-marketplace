# Proposal: Add commission rules, a ledger and simulated payouts

> Status: **approved scope, revision 2** (Phase 5). D2 is approved. Specs, design and tasks are written at the start of Phase 5, against the specs archived by the earlier phases.

## Why

Commission today is one rate per vendor, applied to a reference price behind a fixed 10% markup. There is no ledger, payout, hold,
refund reversal or statement, so nobody can say what a vendor is owed. Commission and payouts are the marketplace's revenue model, and
money errors are the costliest bugs.

## What Changes

- **Commission rules:**
  - Scopes: global, category, vendor, vendor + category.
  - Each rule is a percentage (basis points) and/or a fixed amount per unit, with a validity window.
  - Rules are versioned: an edit closes the old version and creates a new one.
  - Precedence: vendor + category > vendor > category > global; ties go to the newest.
- **Commission lines** are written per order line at split time (rule id + version, base, amount, GST on commission). They are never recalculated when a rule changes; reversals are negative lines.
- **Ledger** (append-only) per vendor:
  - Sale credit at `delivered` (status `held`).
  - Commission, GST on commission, TCS (0.5%) and TDS (0.1%) debits, labelled simulated.
  - `held → available` after a hold period (default 7 days after delivery), by an hourly job.
  - Refund and cancellation reversals.
- **Payout runs (simulated):**
  - Weekly job plus a manual admin action.
  - Per vendor: sum the available balance; if it meets the minimum payout, create a `payout` with `payout_items` and set it to `processing`. It then becomes `paid` with a simulated UTR, or `failed` through a configurable failure rate.
  - Idempotent per (vendor, period). Failed payouts can be retried.
  - **No real money moves.**
- **Reconciliation invariant** tested with property tests, to the paisa: `line_total = vendor_credit + commission + GST on commission + TCS + TDS`.
  Example from `docs/DATABASE_DESIGN.md` §3.3: ₹1,180.00 at 10% + ₹10 → vendor credit **₹1,022.78**.
- **Views:**
  - Vendor earnings (held / available / paid), commission breakdown, ledger and payout statements.
  - Admin commission rules, commission history, ledger and payouts.
  - Tax report CSV (TCS/TDS, simulated).
- **Audit:** every rule create or close writes an audit event (actor, before, after).
- **Replaces** `vendor.commission_rate` and the `pricing.ts` markup. This removes the money-side dependencies listed in `docs/PROPOSED_ARCHITECTURE.md` D2.
  - Existing suborder items keep their snapshots.
  - The migration creates a global rule (10%) plus one vendor rule per existing vendor rate.
  - **BREAKING** for the admin vendor registry (the commission column moves to rules) and the HTTP tests' $110/$90/$20 example.

## Capabilities

### New Capabilities
- `commissions`: rules, resolution, commission lines.
- `payouts`: ledger, holds, payout runs, statements.

### Modified Capabilities
- `vendor-order-routing`: the split writes commission lines instead of the markup allocation.

## Impact

- **Actors:** vendor (owner, manager), admin (finance). **Channels:** both; commission is channel-independent.
- **Backend:**
  - New `finance` module: `commission_rule`, `commission_line`, `ledger_entry`, `payout`, `payout_item`. Migration and backfill of rules.
  - Pure rules for resolution, allocation in paise and GST/TCS/TDS lines.
  - Workflows triggered on suborder events.
  - Jobs: `ledger-release`, `payout-run`.
  - Routes:
    - vendor: `GET /vendors/me/earnings`, `GET /vendors/me/ledger`, `GET /vendors/me/payouts[/:id]`;
    - admin: `GET/POST /admin/marketplace/commission-rules`, `POST …/:id/close`, `GET /admin/marketplace/commission-lines`, `GET /admin/marketplace/ledger`, `GET /admin/marketplace/payouts`, `POST /admin/marketplace/payouts/run`, `POST …/:id/retry`, `GET /admin/marketplace/reports/tax`.
- **Vendor portal:** earnings and payouts pages.
- **Admin extension:** commissions, ledger and payouts pages.
- **Seed:** rules (global, 8 category, 5 vendor), ledger history and 100+ payouts.
- **README:** money model.
- **Touches checkout** (the split writes commission lines) **and vendor routing. design.md required** (money, idempotency, rounding).

## Dependencies

- `add-vendor-fulfilment-and-returns` (delivered and refund events), `build-marketplace-catalog` (categories, INR).

## Out of Scope

- Real payouts (Razorpay Route, Cashfree Easy Split), bank verification.
- Seller invoices and e-invoicing, and GST filings.
- Tiered or promotional commissions and subscription fees.
