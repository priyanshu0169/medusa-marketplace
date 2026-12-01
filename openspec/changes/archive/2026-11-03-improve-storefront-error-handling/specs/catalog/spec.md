## ADDED Requirements

### Requirement: Catalog load failure state
When the storefront bootstrap succeeds but loading products or vendor offers fails, the catalog SHALL show an error state inside the normal shop header and footer, saying "We couldn't load the products" with a "Try again" action. It SHALL NOT show a partially filtered catalog or an empty "No products match" message.

#### Scenario: Offers request fails
- **WHEN** `GET /store/marketplace/offers` returns a 5xx error while the bootstrap succeeds
- **THEN** the shop header is shown with the message "We couldn't load the products" and a "Try again" button, and no product cards are rendered

#### Scenario: Retry succeeds
- **WHEN** the failing request succeeds again and the shopper presses "Try again"
- **THEN** the catalog renders its product cards
