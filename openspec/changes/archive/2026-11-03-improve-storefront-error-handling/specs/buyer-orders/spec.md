## ADDED Requirements

### Requirement: Unknown order page
When the backend answers 404 for `/orders/<id>`, the storefront SHALL show "We couldn't find that order" with a link to `/orders`, inside the shop header and footer. The page SHALL be identical for nonexistent ids and for orders that belong to another customer.

#### Scenario: Nonexistent order id
- **WHEN** a signed-in shopper opens `/orders/order_doesnotexist`
- **THEN** the page shows "We couldn't find that order" and a link to My orders

#### Scenario: Another shopper's order
- **WHEN** a signed-in shopper opens the URL of an order placed by another customer
- **THEN** the page is the same "We couldn't find that order" page, revealing nothing about the order

#### Scenario: Backend contract for nonexistent orders
- **WHEN** a customer calls `GET /store/marketplace/orders/<nonexistent id>`
- **THEN** the response status is 404

### Requirement: Order page load failure
When loading an order fails for any reason other than 404, the order page SHALL show the shop-level error state with "Try again" instead of the not-found page.

#### Scenario: Backend error on order page
- **WHEN** the order request returns a 5xx error
- **THEN** the shopper sees the retryable error state, not "We couldn't find that order"
