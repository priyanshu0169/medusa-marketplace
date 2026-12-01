## ADDED Requirements

### Requirement: Buyer views exclude internal economics
The buyer order view, returned by `GET /store/marketplace/orders/:id` and by `POST /store/marketplace/checkout`, SHALL NOT contain reference prices, commission rates, vendor payouts, marketplace fees, payout or fee totals, or a reconciliation block, at order, suborder or item level. The admin order view (`GET /admin/marketplace/orders/:order_id`) SHALL keep them.

#### Scenario: Buyer view of a Brightline order
- **WHEN** the customer who bought one Brightline item at $110.00 (reference $100) requests the order view
- **THEN** the Brightline suborder shows `subtotal` 110 and its item shows `unit_price` 110 and `line_total` 110, and neither has `vendor_payout`, `marketplace_fee`, `reference_price` or `commission_rate`; the response has no `reconciliation`

#### Scenario: Admin view of the same order
- **WHEN** an admin requests the same order through the admin marketplace API
- **THEN** the Brightline suborder shows `vendor_payout` 90 and `marketplace_fee` 20, and `reconciliation.reconciles` is true (payouts + fees = item total)
