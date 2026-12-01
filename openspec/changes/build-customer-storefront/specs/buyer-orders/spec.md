## MODIFIED Requirements

### Requirement: Order history
`GET /store/marketplace/orders` SHALL return the authenticated customer's most recent 50 parent orders, newest first, each with display id, date, currency, buyer total, routing status and per-supplier suborder references and statuses. `/orders` SHALL render them as cards with status, date, package progress, total and a link to the order, inside the account area, or ask a signed-out visitor to sign in.

#### Scenario: Shopper with orders
- **WHEN** a signed-in shopper with orders opens `/orders`
- **THEN** each order shows "Order #<display_id>", "<n> of <m> packages confirmed", a status label and the total

#### Scenario: No orders
- **WHEN** the shopper has no orders
- **THEN** the page shows "No orders yet" with a link to start shopping

## ADDED Requirements

### Requirement: Order tracking timeline
The order page SHALL show a tracking timeline per seller package: Placed, Confirmed by seller (or Cancelled by seller), Shipped and Delivered, with dates for steps that happened and the later steps shown as upcoming. Shipping and delivery steps stay upcoming until fulfilment exists (Phase 3). The payment method SHALL be shown (Cash on delivery, Pay by invoice or PayPal).

#### Scenario: Waiting for the seller
- **WHEN** a package is still pending at its vendor
- **THEN** its timeline shows Placed with the order date and the remaining steps as upcoming

#### Scenario: Confirmed package
- **WHEN** a vendor accepts its package
- **THEN** the timeline shows Confirmed by seller with the time it was accepted
