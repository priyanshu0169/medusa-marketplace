# vendor-order-routing Specification

## Purpose
Splits each parent order into one suborder per vendor with price and fee snapshots, routes each suborder through the vendor's registered integration, and handles rejection, timeouts and safe retry without duplicate vendor orders.

## Requirements

### Requirement: One suborder per vendor
Routing SHALL create exactly one suborder per vendor in the order, referenced `SO-<display_id>-<VENDOR_CODE>`, with idempotency key `<order_id>:<vendor_code>`. Re-running the split for the same order SHALL return the existing suborders and SHALL NOT create or resend anything.

#### Scenario: Re-run the split
- **WHEN** routing runs a second time for an already split order
- **THEN** the suborder count is unchanged and no new vendor-side order is recorded

### Requirement: Price and fee allocation
Each suborder item SHALL snapshot unit price, reference price, commission rate, line total, vendor payout and marketplace fee, computed in integer cents. Vendor payout SHALL be reference price × (1 − commission) per unit; the fee SHALL be line total − payout, so payouts plus fees equal the item total exactly.

#### Scenario: $100 reference price
- **WHEN** a product with a $100 reference price and 10% commission is ordered once
- **THEN** the line total is $110, the vendor payout $90 and the marketplace fee $20

### Requirement: Adapter-based routing
Each suborder SHALL be delivered through the adapter registered for the vendor's `adapter_type`. An unregistered adapter type SHALL fail loudly instead of falling back. Portal vendors SHALL leave the suborder `pending` for the vendor to decide.

#### Scenario: Portal vendor
- **WHEN** an order contains a portal vendor's line
- **THEN** that suborder stays `pending` and the parent status is `awaiting_vendors`

### Requirement: Independent outcomes
A vendor's rejection SHALL mark only its suborder `rejected`. A timeout, unavailability or unexpected adapter error SHALL mark the suborder `needs_review` and SHALL NOT trigger an automatic resubmission. Every attempt and decision SHALL be recorded in the submission audit log.

#### Scenario: One vendor times out
- **WHEN** one vendor times out and the others accept
- **THEN** only that suborder is `needs_review` and the parent status is `needs_review`

### Requirement: Safe retry
The admin "Retry safely" action SHALL first look up the idempotency key at the vendor and adopt an existing result; only when the vendor does not have the order SHALL it resubmit with the same key. Rejected and portal suborders SHALL NOT be retried.

#### Scenario: Vendor already had the order
- **WHEN** the admin retries a `needs_review` suborder that the vendor actually received
- **THEN** the suborder adopts the vendor's result and the vendor still has exactly one order for that key

### Requirement: Parent routing status
The parent status SHALL be `routed` when all suborders are accepted, otherwise `needs_review` if any needs review, otherwise `awaiting_vendors` if any is pending, otherwise `partially_failed` if any was accepted, otherwise `failed`.

#### Scenario: Mixed accept and reject
- **WHEN** one suborder is accepted and the other rejected
- **THEN** the parent status is `partially_failed`

## Evidence
- Unit: `pricing.unit.spec.ts`, `group-by-vendor.unit.spec.ts`, `vendor-routing.unit.spec.ts`, `vendor-portal.unit.spec.ts`.
- HTTP: `marketplace-checkout.spec.ts` (split, $110/$90/$20, timeout + retry without duplicate, re-run is a no-op).

## Known Gaps
- Routing runs synchronously in the checkout request; production needs a durable job on `order.placed` with backoff and alerting.
- Adapters are mocks; no real vendor API is integrated. Rejected suborders are final (no re-routing, refunds or partial cancellation).
- Fees are illustrative; there is no accounting ledger or payout.
