# market-setup Specification

## Purpose
How NexaMart sells in India: the INR region with tax-inclusive prices, simulated GST by product type, the default region the storefront boots into, free delivery within India and cash on delivery that authorises without collecting money.

## Requirements

### Requirement: India region in INR
The NexaMart seed SHALL create a region "India" with currency `inr`, country `in`, automatic taxes, and tax-inclusive prices for INR, and SHALL make it the store's default region. INR SHALL be the store's default currency. Prices SHALL be stored in major units (₹1,499.00 is stored as `1499`).

#### Scenario: Seeded India region
- **WHEN** `npm run seed:nexamart` runs on an empty database
- **THEN** the store's default region is "India" with currency `inr` and country `in`, and its INR price preference is tax-inclusive

#### Scenario: Price in the Store API
- **WHEN** a client lists a seeded product priced at ₹1,499 in the India region
- **THEN** the variant's `calculated_price.calculated_amount` is 1499 and its currency is `inr`

### Requirement: Simulated GST
The tax region `in` SHALL hold GST rates of 0%, 5%, 12%, 18% (default) and 28%, each named "GST <n>% (simulated)". A product's rate SHALL come from its product type "GST <n>%", which the catalog workflow assigns from the category's GST slab. Totals SHALL be tax-inclusive, so the shopper pays the listed price.

#### Scenario: 18% item in a cart
- **WHEN** a cart in the India region holds one item listed at ₹1,180.00 in an 18% category
- **THEN** the cart total is 1180 and its tax total is 180

#### Scenario: Labelled as simulated
- **WHEN** the tax lines of that cart are read
- **THEN** each line's tax rate name contains "(simulated)"

### Requirement: Default region in the storefront bootstrap
`GET /marketplace/storefront-config` SHALL return the store's default region as `region`, or the first region when no default is set. The storefront SHALL format money in the region's currency with the `en-IN` locale for INR (for example "₹1,499.00").

#### Scenario: Two regions, India default
- **WHEN** both the retired USD region and the India region exist and India is the store default
- **THEN** the bootstrap `region.currency_code` is `inr`

#### Scenario: Storefront price format
- **WHEN** a product priced at 1499 INR is shown on a product page
- **THEN** the price reads "₹1,499.00"

### Requirement: Delivery within India
The seed SHALL provide a free "Standard delivery" shipping option for addresses in India, so that INR carts can be checked out.

#### Scenario: Shipping option for an Indian address
- **WHEN** an INR cart has a shipping address with country `in`
- **THEN** `GET /store/shipping-options?cart_id=` lists "Standard delivery" at 0

### Requirement: Cash on delivery, authorise-only
A COD payment provider SHALL authorise the order total without moving money, and be enabled in the India region. COD SHALL be allowed in both sales channels. It SHALL never record a capture at checkout; capturing on delivery is out of scope until fulfilment exists.

#### Scenario: Consumer COD checkout
- **WHEN** a signed-in Consumer-channel shopper checks out an INR cart with `payment: {method: "cod"}`
- **THEN** one order is created, its payment is authorised but not captured, and the buyer order view shows the payment method `cod`

#### Scenario: Client-reported status ignored
- **WHEN** the checkout body for COD contains extra fields such as `status: "captured"`
- **THEN** the fields are ignored and the payment is only authorised
