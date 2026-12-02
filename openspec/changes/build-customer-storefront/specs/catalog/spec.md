## MODIFIED Requirements

### Requirement: Channel-scoped catalog listing
The product listing (`/search`, category pages and vendor pages) SHALL list products from the search read model visible to the active channel's publishable key, showing for each the image, title, brand, seller, rating and price for the store currency. A product SHALL be listed only when it is published, has a price and its vendor is active.

#### Scenario: Consumer channel sees fewer products
- **WHEN** the shopper browses `/search` with the Consumer channel, and then with the Business channel
- **THEN** business-only products (for example office printer paper) are listed only in Business, and Business lists at least as many products as Consumer

#### Scenario: Product without an active offer
- **WHEN** a published product's vendor is not active
- **THEN** the product is not listed

#### Scenario: Only a later variant is sellable
- **WHEN** a product has several variants with different prices
- **THEN** its card shows "From" the lowest price

#### Scenario: Variant without a price
- **WHEN** a product has no price in the store currency
- **THEN** the product is not listed, and no "₹0.00" price is shown anywhere

### Requirement: Supplier filter
The listing SHALL offer a vendor facet with the vendors that have listed products and their counts; `/search?vendor=<code>` SHALL list only that vendor's products and show the result count. `/?vendor=<code>` SHALL redirect to `/vendors/<code>`.

#### Scenario: Filter by supplier
- **WHEN** the shopper opens `/search?vendor=<code>` for a vendor with listed products
- **THEN** every listed card shows "Sold by <that vendor>" and the result count matches the facet count

#### Scenario: Filter with no matches
- **WHEN** the filters match no products
- **THEN** the page shows "No products match these filters."

### Requirement: Browsing is open, buying needs an account
Anonymous shoppers SHALL be able to browse the homepage, listings, vendor pages and product pages. Adding to cart or to the wishlist while signed out SHALL send the shopper to sign in and then return them to the page they were on.

#### Scenario: Add to cart while signed out
- **WHEN** a signed-out shopper presses Add to cart on `/search?q=kurta`
- **THEN** they are sent to `/login` with `returnTo` set to `/search?q=kurta`

#### Scenario: Add to cart on a product page while signed out
- **WHEN** a signed-out shopper selects a variant on `/products/<handle>` and presses Add to cart
- **THEN** they are sent to `/login` with `returnTo` set to `/products/<handle>?variant=<selected variant id>`, and after signing in the same variant is selected and nothing has been added yet

### Requirement: Catalog load failure state
When the storefront bootstrap succeeds but loading products fails, the listing SHALL show an error state inside the normal shop header and footer, saying "We couldn't load the products" with a "Try again" action. It SHALL NOT show a partial list or an empty "No products match" message.

#### Scenario: Offers request fails
- **WHEN** `GET /store/marketplace/search` returns a 5xx error while the bootstrap succeeds
- **THEN** the shop header is shown with the message "We couldn't load the products" and a "Try again" button, and no product cards are rendered

#### Scenario: Retry succeeds
- **WHEN** the failing request succeeds again and the shopper presses "Try again"
- **THEN** the listing renders its product cards

### Requirement: Catalog cards open the product page
Each product card SHALL link to its product's page. A product with more than one variant SHALL show "From" with its lowest price and a "Choose options" button that opens the product page. A product with one variant SHALL have an Add to cart button. Every card SHALL have a wishlist heart.

#### Scenario: Card opens the product page
- **WHEN** the shopper clicks a card's title or image
- **THEN** the product page `/products/<handle>` for that product opens

#### Scenario: Multi-variant card
- **WHEN** the listing shows a smartphone with 128 GB and 256 GB variants
- **THEN** its card shows "From" the lower price and a "Choose options" button, and has no Add to cart button

#### Scenario: Single-variant card unchanged
- **WHEN** the listing shows a product with exactly one variant
- **THEN** its card shows that price and an Add to cart button

#### Scenario: Supplier filter on a product with several suppliers
- **WHEN** the shopper opens a vendor's page
- **THEN** every card shows "Sold by" that vendor

### Requirement: Product detail page
The storefront SHALL show a page at `/products/<handle>` for each product listed in the active channel, with an image gallery, title, brand, rating summary, the selected variant's price for the region (Medusa's calculated price), stock, seller card with rating and a link to the seller's page, description, specifications from the category attributes, reviews, related products from the same category, recently viewed products and a wishlist heart. The browser title SHALL include the product title.

#### Scenario: Open a product
- **WHEN** a shopper opens a seeded laptop's page in the Consumer channel
- **THEN** the page shows its gallery, title, brand, "₹" price, "Sold by" its vendor with a link to `/vendors/<code>`, and specifications including RAM with its unit

#### Scenario: Price comes from Medusa
- **WHEN** the product page shows a variant's price
- **THEN** it equals that variant's calculated price for the region returned by the Store API, and no price is accepted from the URL

#### Scenario: Buy now
- **WHEN** a signed-in shopper chooses a variant and quantity and selects "Buy now"
- **THEN** that line is added to their cart through the same server action as Add to cart (only the variant and quantity are sent) and the cart page opens at its checkout step; signed-out shoppers are sent to sign in, and an unavailable variant shows no Buy now

## ADDED Requirements

### Requirement: Product image gallery
The product page SHALL show all product images with thumbnails to switch between them, keyboard and swipe navigation, zoom towards the cursor on devices with a mouse, and the main image loaded eagerly while others load lazily. Seeded products in a category without catalog photos SHALL keep a deterministic gallery of three generated views, created once and reused.

#### Scenario: Switch images
- **WHEN** a shopper selects the second thumbnail or presses the right arrow key on the gallery
- **THEN** the main image changes to the second image

#### Scenario: Gallery repair on rerun
- **WHEN** the seed runs on a database whose seeded products have only a thumbnail and whose category has no catalog photos
- **THEN** each gets its three gallery images, and a further run adds nothing

### Requirement: Catalog photography
Seeded products SHALL use the openly licensed photos in `catalog-photos/sources.json`, self-hosted by the storefront as square 480 and 1000 px WebP: their model's photos, or one category photo when the model has none. Each catalog photo SHALL be captioned "Representative photo" with its source (and author and license when attribution is required), and `/credits` SHALL list every photo with source and license.

#### Scenario: Catalog photography
- **WHEN** the seed runs with `NEXAMART_MEDIA_BASE_URL=https://shop.example.com`
- **THEN** every seeded product whose category has photos gets `https://shop.example.com/catalog/<leaf>/<key>-1000.webp` URLs (its model's photos, or one category photo), a rerun changes nothing, and the storefront serves those images from its own `/catalog/` path whatever origin the URL names
