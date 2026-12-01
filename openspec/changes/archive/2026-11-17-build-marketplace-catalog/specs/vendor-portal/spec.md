## REMOVED Requirements

### Requirement: Vendor catalog management
**Reason**: The reference-price markup is removed (D2): vendors now set the selling price, and catalog edits gain status locks and moderation rules.
**Migration**: Replaced by "Vendor catalog editing". Clients send `price` instead of `reference_price`.

## ADDED Requirements

### Requirement: Vendor catalog editing
An `active` or `onboarding` vendor SHALL list its own products and edit their title, description, INR price and stock. An offer id that isn't the vendor's SHALL return 404. A `rejected` or `suspended` vendor SHALL get 400 "Vendor is <status>; the catalog is locked". A price change SHALL set the buyer price to exactly that price. A title change on an approved product SHALL send it back to moderation.

#### Scenario: Another vendor's product
- **WHEN** a vendor edits an offer id that belongs to another vendor
- **THEN** the response is 404 and nothing changes

#### Scenario: Price change
- **WHEN** a vendor changes a product's price to ₹1,250
- **THEN** the product's calculated price becomes 1250 and its moderation status is unchanged

#### Scenario: Suspended vendor edits
- **WHEN** a suspended vendor tries to edit a product
- **THEN** the request fails with "Vendor is suspended; the catalog is locked" and nothing changes
