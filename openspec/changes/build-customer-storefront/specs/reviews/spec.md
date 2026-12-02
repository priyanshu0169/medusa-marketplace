## Purpose
Product reviews and ratings: who can write them, how they appear on product pages, how product and vendor ratings are computed, and how admins moderate them.

## ADDED Requirements

### Requirement: Writing reviews
A signed-in customer SHALL be able to rate a product 1–5 with an optional title (up to 120 characters) and text (up to 2,000 characters) through `POST /store/marketplace/products/:handle/reviews`, once per product, and edit or delete their own review. A review SHALL be marked "Verified purchase" when the customer has an order containing the product. Anonymous requests SHALL answer 401.

#### Scenario: First review
- **WHEN** a signed-in customer rates a product 4 with a title and text
- **THEN** the response is 201, the review appears on the product page, and the product's rating summary includes it

#### Scenario: Second review by the same customer
- **WHEN** the same customer posts another review for that product
- **THEN** the response is 409 and the existing review is unchanged

#### Scenario: Invalid rating
- **WHEN** the rating is 0, 6 or not a whole number
- **THEN** the response is 400

### Requirement: Reading reviews
`GET /store/marketplace/products/:handle/reviews` SHALL return published reviews (newest, highest or lowest rating first; 10 per page) with the author's first name and last initial, the rating, title, text, date and verified flag, plus a summary: average, count and count per star. Hidden reviews SHALL NOT appear in lists or summaries.

#### Scenario: Summary
- **WHEN** a product has published reviews rated 5, 4 and 4
- **THEN** the summary shows average 4.3 from 3 reviews, with 1 five-star and 2 four-star

### Requirement: Ratings in listings and vendor ratings
Product documents in the search read model SHALL carry the average rating and review count, and search SHALL filter and sort by them. A vendor's rating SHALL be the average of the published reviews of all its products.

#### Scenario: Rating filter
- **WHEN** a shopper filters by "4 stars & up"
- **THEN** every result has an average rating of at least 4

### Requirement: Review moderation
Admins SHALL list reviews by status and hide or restore a review through `/admin/marketplace/reviews`, which answers 401 to non-admins. Hiding SHALL remove the review from the product page and from the ratings.

#### Scenario: Hide a review
- **WHEN** an admin hides a review
- **THEN** it disappears from the product page and the product's rating summary is recomputed without it

### Requirement: Seeded reviews
The NexaMart seed SHALL add deterministic demo reviews from seeded customers to approved products, labelled with `metadata.demo` and a `seed_key`, without duplicates on reruns.

#### Scenario: Rerun
- **WHEN** the seed runs twice
- **THEN** the number of reviews is the same after both runs

#### Scenario: Demo reviews are disclosed
- **WHEN** a shopper reads the reviews of a product with seeded reviews
- **THEN** the API marks each seeded review `demo: true` and the summary reports `demo_count`; each such review shows a "Demo review" tag and never a "Verified purchase" badge, the summary states that the ratings include demo reviews seeded for this portfolio project, and the site banner and footer say reviews are demo data
