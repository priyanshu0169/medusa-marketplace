# Spec Delta: cart

## ADDED Requirements

### Requirement: Cart lines name the variant
Each line on `/cart` SHALL show its variant title after the product title (for example "Vinyl Exam Gloves, Box of 100 · Medium"), so lines for different variants of one product are distinguishable. A line whose variant is a product's default single variant, titled "Standard", SHALL show only the product title.

#### Scenario: Two sizes of one product
- **WHEN** a signed-in shopper has Size Small × 1 ($9.90) and Size Medium × 2 ($19.80) of "Vinyl Exam Gloves, Box of 100" in the cart
- **THEN** the cart shows two lines, labeled "· Small" and "· Medium", with line totals $9.90 and $19.80 and a cart total that includes both ($29.70 for these two lines)

#### Scenario: Single-variant product
- **WHEN** the cart contains "Nitrile Exam Gloves, Box of 100" (single variant "Standard")
- **THEN** its line shows "Nitrile Exam Gloves, Box of 100" with no variant label, as before
