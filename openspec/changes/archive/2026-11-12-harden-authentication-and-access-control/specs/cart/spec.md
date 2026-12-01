## ADDED Requirements

### Requirement: Allocation excludes internal economics
`GET /store/marketplace/carts/:id/allocation` SHALL return `currency_code`, `problems`, and per vendor group only the vendor code and name plus lines with line item id, product title, vendor SKU, quantity, unit price and line total. It SHALL NOT return vendor payouts, marketplace fees or allocation totals. Ownership rules SHALL be unchanged.

#### Scenario: Mixed-vendor cart preview
- **WHEN** the owner of a cart with Apex, Brightline and Cedar lines requests the allocation
- **THEN** the groups are apex, brightline and cedar in that order, each line has `line_total` (for example 110 for one Brightline stool), and no group, line or top-level field contains `vendor_payout`, `marketplace_fee` or `totals`

#### Scenario: Another shopper's cart
- **WHEN** a customer requests allocation for a cart they don't own
- **THEN** the response is still 404 "Cart <id> not found"
