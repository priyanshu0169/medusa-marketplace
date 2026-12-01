## MODIFIED Requirements

### Requirement: Change and remove lines
On `/cart` lines SHALL be grouped by seller ("Sold by <vendor>", one group per vendor), and the shopper SHALL be able to change a line's quantity, remove it, or move it to the wishlist. Quantity 0 SHALL remove the line, and totals SHALL be recalculated by Medusa.

#### Scenario: Remove a line
- **WHEN** the shopper sets a line's quantity to 0
- **THEN** the line is deleted and the cart total no longer includes it

#### Scenario: Grouped by seller
- **WHEN** the cart holds products from two vendors
- **THEN** the cart shows two seller groups, each with its own lines and subtotal

#### Scenario: Move to wishlist
- **WHEN** the shopper chooses "Move to wishlist" on a line
- **THEN** the line is removed from the cart, the product is in the wishlist, and a toast confirms it
