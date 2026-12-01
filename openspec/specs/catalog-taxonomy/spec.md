# catalog-taxonomy Specification

## Purpose
The marketplace catalog structure on top of Medusa products: the category tree with counts, category GST and HSN data, brands, category-specific attributes with inheritance and validation, and the product extras the storefront shows.

## Requirements

### Requirement: Category tree
Categories SHALL be Medusa product categories, up to three levels deep. `GET /store/marketplace/categories` SHALL return the active, public tree with id, name, handle, parent and the number of approved products visible in the request's sales channel, including descendants.

#### Scenario: Tree with counts
- **WHEN** an anonymous client calls the endpoint with the Consumer publishable key on the seeded database
- **THEN** "Electronics" contains "Laptops", and each node's `product_count` counts only approved Consumer-channel products of that node and its descendants

#### Scenario: Missing publishable key
- **WHEN** the request has no publishable key
- **THEN** the response is 400, as for any Store route

### Requirement: Category metadata
Each category SHALL have a `category_meta` record with an HSN code, a GST slab of 0, 5, 12, 18 or 28 percent, and a featured flag. A category without a record SHALL use its nearest ancestor's values, and 18% when none exists. Admins SHALL manage it with `GET/POST /admin/marketplace/category-meta/:category_id`.

#### Scenario: Inherited GST slab
- **WHEN** a product is created in "Gaming Laptops", which has no own record, under "Laptops" with an 18% slab
- **THEN** the product's type is "GST 18%"

#### Scenario: Invalid slab
- **WHEN** an admin sets a GST slab of 15
- **THEN** the response is 400 and the record is unchanged

### Requirement: Brands
Admins SHALL create, update and deactivate brands (name, unique slug, description, active flag) through `/admin/marketplace/brands`. `GET /store/marketplace/brands` SHALL list active brands that have approved products. A product SHALL belong to at most one brand, through a module link.

#### Scenario: Duplicate slug
- **WHEN** an admin creates a brand whose slug already exists
- **THEN** the response is 409 and no brand is created

#### Scenario: Inactive brand hidden
- **WHEN** an admin deactivates a brand
- **THEN** it is absent from the store brand list, and new products can't be assigned to it

### Requirement: Category-specific attributes
Admins SHALL define attributes per category with key, label, type (`text`, `number`, `boolean` or `enum`), optional unit, enum options, required and filterable flags. A category's effective attributes SHALL be its own plus every ancestor's; a child SHALL NOT redefine an ancestor's key. `GET /store/marketplace/categories/:handle/attributes` SHALL return the effective definitions.

#### Scenario: Inherited definitions
- **WHEN** "Electronics" defines `warranty_months` and "Laptops" defines `ram_gb`
- **THEN** the effective attributes of "Laptops" are `warranty_months` and `ram_gb`

#### Scenario: Redefined key
- **WHEN** an admin defines `ram_gb` on "Gaming Laptops" while "Laptops" already defines it
- **THEN** the response is 409

### Requirement: Attribute values are validated
When a product is created or edited with `attributes`, each value SHALL match its effective definition: a number for `number`, true or false for `boolean`, one of the options for `enum`, and a non-empty string of at most 200 characters for `text`. Every required attribute SHALL be present. Unknown keys SHALL be refused. Values SHALL be stored typed, one per product and attribute.

#### Scenario: Missing required attribute
- **WHEN** a vendor creates a "Laptops" product without the required `ram_gb`
- **THEN** the request fails with 400 naming `ram_gb`, and no product is created

#### Scenario: Wrong type
- **WHEN** `ram_gb` is sent as "sixteen"
- **THEN** the request fails with 400 "ram_gb must be a number"

### Requirement: Product extras endpoint
`GET /store/marketplace/products/:handle/extras` SHALL return, for an approved product visible in the request's channel: brand (name, slug), vendor (name, code), category path from the root, and specifications as label, value and unit in definition order. Otherwise it SHALL answer 404.

#### Scenario: Laptop specifications
- **WHEN** a client requests the extras of a seeded laptop with `ram_gb` 16
- **THEN** the specifications include label "RAM", value 16 and unit "GB", and the category path ends with "Laptops"

#### Scenario: Pending product
- **WHEN** the product is still pending approval
- **THEN** the response is 404
