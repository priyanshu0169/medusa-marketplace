## Purpose
Saving products for later (the wishlist, per customer) and the recently viewed products of a browser.

## ADDED Requirements

### Requirement: Wishlist API
`GET`, `POST` and `DELETE /store/marketplace/wishlist` SHALL list, add and remove the signed-in customer's saved products (by product id). Adding a product twice SHALL keep one entry. The list SHALL return each product's card data from the search read model when the product is visible in the channel, and mark the others as unavailable. Anonymous requests SHALL answer 401.

#### Scenario: Add and list
- **WHEN** a signed-in customer adds two products and then one of them again
- **THEN** the wishlist holds two products, newest first

#### Scenario: Product no longer available
- **WHEN** a saved product is unpublished
- **THEN** the wishlist still lists it as "No longer available", without a price or add-to-cart action

### Requirement: Wishlist in the storefront
Product cards and product pages SHALL have a heart toggle that saves or removes the product, with a toast. `/wishlist` SHALL list saved products with add-to-cart and remove actions. A signed-out shopper pressing the heart SHALL be sent to sign in and returned to the page.

#### Scenario: Heart while signed out
- **WHEN** a signed-out shopper presses the heart on a card
- **THEN** they are sent to `/login` with `returnTo` set to that page

#### Scenario: Move from cart
- **WHEN** a shopper chooses "Move to wishlist" on a cart line
- **THEN** the line leaves the cart and the product is in the wishlist

### Requirement: Recently viewed products
The storefront SHALL remember the last 12 product pages viewed in the browser (a cookie holding product handles, newest first, no duplicates) and show them on the product page, the homepage and the account overview, limited to products visible in the current channel.

#### Scenario: Viewing products
- **WHEN** a shopper views products A, B and then A again
- **THEN** recently viewed shows A then B, and the current product is left out of the list on its own page
