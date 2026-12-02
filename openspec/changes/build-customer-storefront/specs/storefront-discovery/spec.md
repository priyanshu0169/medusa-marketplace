## Purpose
How shoppers move around NexaMart: the shop layout and navigation, the homepage, listing and category pages with filters, and vendor storefronts, all built from catalog data and scoped to the active channel.

## ADDED Requirements

### Requirement: Shop layout and navigation
Every shop page SHALL have a header with the logo, a search box with suggestions, a category menu, the channel switch, and links to the account, wishlist and cart (with item counts), and a footer whose links all lead to existing pages. Below 1024 px the menu SHALL open in a drawer. The layout SHALL work from 360 px wide without horizontal scrolling.

#### Scenario: Category menu
- **WHEN** a shopper opens the category menu
- **THEN** the root categories and their subcategories are listed from the category API, and each opens its category page

#### Scenario: Mobile
- **WHEN** the storefront is used 390 px wide
- **THEN** the menu opens in a drawer, search stays reachable, and no page scrolls horizontally

#### Scenario: Suggestions open results
- **WHEN** a shopper types "kur" and chooses a suggested product
- **THEN** its product page opens; pressing Enter instead opens `/search?q=kur`

#### Scenario: Highlighted suggestions and recent searches
- **WHEN** a shopper types "sare", searches, and later focuses the empty search box
- **THEN** the suggestions show "sare" in bold within each match, and the empty box lists "sare" under Recent searches (newest first, at most 6, case-insensitive duplicates dropped, kept only in this browser's storage) with a control to clear them

### Requirement: Homepage
`/` SHALL show a hero, featured categories, best sellers, new arrivals, top-rated products and featured vendors from `GET /store/marketplace/home`, featured brands (the brands with the most listed products, from the search API's brand facet), plus the shopper's recently viewed products, all scoped to the channel. Sections with no data SHALL be omitted, not shown empty. Marketing copy SHALL NOT state catalog sizes, ratings or service promises the data does not support.

#### Scenario: Seeded homepage
- **WHEN** an anonymous shopper opens `/` on the NexaMart seed
- **THEN** featured categories, best sellers, new arrivals, top rated, featured brands and featured vendors are shown, each card linking to a real page; a brand tile opens `/search?brand=<slug>` and shows that brand's product count

#### Scenario: Legacy supplier link
- **WHEN** a shopper opens `/?vendor=<code>`
- **THEN** they are redirected to `/vendors/<code>`

### Requirement: Listing and category pages
`/search` and `/c/<category handle>` SHALL list products with filters (category, brand, vendor, price, rating, availability and the category's filterable attributes), sorting and pagination, all in the URL. A category page SHALL show breadcrumbs and subcategories. Below 1024 px the filters SHALL open in a sheet.

#### Scenario: Filters in the URL
- **WHEN** a shopper filters Laptops by brand and a maximum price, sorts by price and opens page 2
- **THEN** the URL holds every choice, reloading shows the same results, and Back restores the previous state

#### Scenario: No results
- **WHEN** filters match nothing
- **THEN** the page says "No products match these filters" and offers to clear them

#### Scenario: Search failure
- **WHEN** the search API fails
- **THEN** the page shows an error state with "Try again" inside the normal layout

### Requirement: Vendor storefronts
`GET /store/marketplace/vendors/:code` SHALL return an active vendor's public profile (name, description, city and state, member since, rating and review count, product count in the channel, top categories); other vendors SHALL answer 404. `/vendors/<code>` SHALL show the profile and the vendor's products with search, filters and sorting.

#### Scenario: Vendor page
- **WHEN** a shopper opens `/vendors/nx-ganesh-electronics`
- **THEN** the page shows Ganesh Electronics with its rating and products, and every product card says it is sold by Ganesh Electronics

#### Scenario: Suspended vendor
- **WHEN** a shopper opens the page of a suspended vendor
- **THEN** the page shows "Seller not found" and the API answers 404

### Requirement: Loading, empty, error and feedback states
Every shop page that loads data SHALL show a skeleton while loading, an empty state when there is nothing to show, an error state with a retry action when loading fails, and a toast after every action (add to cart, wishlist, review, address saved).

#### Scenario: Slow listing
- **WHEN** search results take time to load
- **THEN** skeleton cards are shown in the grid until they arrive
