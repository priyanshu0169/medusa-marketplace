## Purpose
How shoppers find products: a PostgreSQL read model of the sellable catalog, the search and suggestions APIs with typo tolerance, facets, sorting and pagination per sales channel, and how the read model is kept fresh (D11).

## ADDED Requirements

### Requirement: Search read model
The `search` module SHALL keep one document per published product of an active vendor with an INR price: title, handle, thumbnail, brand, vendor, category path, attributes, price range, availability, sales channels, rating, review count, sales count and a weighted full-text document. Products that are unpublished, deleted, unpriced or owned by an inactive vendor SHALL have no document.

#### Scenario: Approved product indexed
- **WHEN** an admin approves a pending product and the index is refreshed
- **THEN** `GET /store/marketplace/search?q=<its title>` returns it with its brand, vendor, price and category

#### Scenario: Hidden products not indexed
- **WHEN** a product is rejected, a vendor is suspended, or a product is retired by `retire:usd`
- **THEN** after a refresh none of those products is returned by any search

### Requirement: Search API
`GET /store/marketplace/search` SHALL accept `q`, `category` (handle, descendants included), `brand`, `vendor` (repeatable), `price_min`, `price_max`, `rating` (minimum), `in_stock`, `attr.<key>` for filterable attributes, `handles`, `sort` (`relevance`, `price_asc`, `price_desc`, `newest`, `rating`, `popular`), `page` and `limit` (1–48), and SHALL return products, `count`, `page`, `pages` and facets. Results SHALL be limited to the publishable key's sales channel.

#### Scenario: Channel separation
- **WHEN** the same search runs with the Consumer key and then the Business key
- **THEN** business-only products appear only in the Business results, and facet counts differ accordingly

#### Scenario: Invalid parameters
- **WHEN** `limit=500`, `sort=unknown` or `price_min=abc` is sent
- **THEN** the response is 400 naming the parameter

#### Scenario: Handles keep their order
- **WHEN** `handles=a,b,c` is sent
- **THEN** the products come back in the order a, b, c, leaving out any that aren't visible in the channel

### Requirement: Typo tolerance and fallback
Each query word that isn't in the catalog vocabulary SHALL be replaced by the closest vocabulary word (trigram similarity above 0.2 or edit distance up to 2), and the response SHALL include `corrected_query` when a word changed. When all words together match nothing, products matching any word SHALL be returned, ranked.

#### Scenario: Misspelled query
- **WHEN** a shopper searches "pressure coker"
- **THEN** the results are pressure cookers and `corrected_query` is "pressure cooker"

#### Scenario: Partial match
- **WHEN** no product matches all of "cotton kurta" but kurtas exist
- **THEN** kurtas are returned instead of an empty result

### Requirement: Facets
The response SHALL include counts for categories, brands, vendors, price bands, minimum ratings and availability, and for the filterable attributes of the selected category. Each facet's counts SHALL apply every other active filter but not its own, so a shopper can widen a choice.

#### Scenario: Brand facet with a brand selected
- **WHEN** the shopper filters laptops by brand Zenbyte
- **THEN** the results are Zenbyte laptops, and the brand facet still lists the other laptop brands with their counts

### Requirement: Sorting and pagination
Results SHALL be ordered by the chosen sort with the product id as a tie-break, so pages never repeat or skip a product. `relevance` without a query SHALL order by popularity.

#### Scenario: Price ascending across pages
- **WHEN** the shopper reads page 1 and page 2 of a category sorted by `price_asc` with `limit=24`
- **THEN** prices never decrease across the two pages and no product appears twice

### Requirement: Suggestions
`GET /store/marketplace/search/suggestions?q=` SHALL return, for a query of at least 2 characters, up to 6 matching search terms, up to 5 products (title, handle, thumbnail, price) and up to 4 categories, all limited to the channel.

#### Scenario: Prefix suggestions
- **WHEN** a shopper types "lap"
- **THEN** the suggestions include the term "laptops", laptop products and the Laptops category

### Requirement: Index freshness
The read model SHALL be refreshed for the products concerned when products, variants, prices, stock, orders, reviews or vendor statuses change, fully rebuilt by a scheduled job every 15 minutes, and rebuilt on demand by `npm run search:reindex`. The NexaMart seed SHALL rebuild it when it finishes.

#### Scenario: Price change
- **WHEN** a vendor changes a product's price
- **THEN** after the refresh the search result shows the new price

#### Scenario: Rebuild command
- **WHEN** `npm run search:reindex` runs
- **THEN** every visible product has exactly one document and the vocabulary is rebuilt
