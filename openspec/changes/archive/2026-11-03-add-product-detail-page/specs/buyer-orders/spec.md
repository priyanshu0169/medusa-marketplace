# Spec Delta: buyer-orders

## ADDED Requirements

### Requirement: Order lines name the variant
`GET /store/marketplace/orders/:id` SHALL include, for each suborder item, the `variant_title` of the ordered variant (string, or null when unknown). This is an additive field. The order page SHALL show it after the product title with the same rule as the cart: a product's default single variant "Standard" is not labeled. Ownership rules SHALL be unchanged.

#### Scenario: Variant title in the order view
- **WHEN** the customer who ordered Size Medium × 2 of "Vinyl Exam Gloves, Box of 100" requests the order view
- **THEN** the Apex suborder's item has `variant_title` "Medium", `quantity` 2 and `line_total` 19.8

#### Scenario: Order confirmation shows the size
- **WHEN** that customer opens `/orders/<id>` after placing the order
- **THEN** the Apex package lists "Vinyl Exam Gloves, Box of 100 · Medium"

#### Scenario: Single-variant item unchanged
- **WHEN** an order contains "Nitrile Exam Gloves, Box of 100"
- **THEN** the order view returns `variant_title` "Standard" and the order page shows the product title without a variant label

#### Scenario: Another shopper's order
- **WHEN** a different customer requests that order id
- **THEN** the response is still 404 "Order <id> not found" and contains no items
