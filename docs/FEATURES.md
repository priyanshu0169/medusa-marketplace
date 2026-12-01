# Features

What NexaMart does today and the rules behind it. Phase 2 items are marked; they're implemented in code but the
OpenSpec change isn't verified and archived yet. The capability specs in [`openspec/specs/`](../openspec/specs) are
the authoritative behaviour, each with its test evidence and known gaps.

## Multi-vendor orders

- One mixed-vendor cart becomes **one Medusa order** (the parent order) and **one suborder per vendor**.
- `POST /store/marketplace/checkout` validates that every line maps to an active offer of an active vendor, applies
  the channel and payment rules, completes the cart with Medusa's `completeCartWorkflow`, then routes the order.
- Each suborder item snapshots the unit price, commission rate, vendor payout and marketplace fee, so later catalog
  changes don't alter existing orders. Amounts use integer minor units and always reconcile to the buyer total.
- Parent status: `routed` (all accepted), `awaiting_vendors` (a portal vendor hasn't decided), `needs_review` (an
  outcome is unknown), `partially_failed`, or `failed`.

### Vendor integrations and failure handling

- Each vendor has an `adapter_type`. The router resolves it from a registry, so checkout has no vendor-specific
  branches. Adding a vendor that uses an existing integration type is configuration only.
- Mock API vendors answer immediately and support simulation modes (accept, reject, timeout, unavailable). Portal
  vendors decide in the vendor portal.
- Every suborder has a stable idempotency key (`<order_id>:<vendor_code>`), and every attempt is stored with its
  vendor-specific payload.
- A timeout or unavailable vendor marks the suborder `needs_review`; it is **never resubmitted automatically**.
  "Retry safely" in the admin first asks the vendor whether it already has the order, adopts its result if it does,
  and resubmits with the **same** key only if it doesn't.

## Pricing and commission (illustrative)

- The vendor sets the tax-inclusive selling price. The marketplace takes a commission (10% by default per vendor):
  for a ₹1,000 item, the vendor's entitlement is ₹900 and the marketplace fee ₹100.
- Prices always come from Medusa's pricing module; the client sends only variant ids and quantities.
- Commission rules per category and payout runs are planned for Phase 5.

## Channels

- **Consumer** and **Business** are Medusa sales channels, each with its own publishable key. Products can be sold in
  one or both. The storefront has a channel switch in the header.
- Channel visibility is enforced by Medusa through the publishable key, so business-only products never appear in
  consumer pages, search, suggestions or home sections.
- The storefront name, logo text and colours come from a single `tenant_config` record, so branding is configuration.

## Vendors

### Onboarding

- `/vendor/register` takes the company, contact, login email and password. The backend creates a Medusa auth identity
  for actor type `vendor`, then a vendor with status `onboarding`, bound through `app_metadata.vendor_id`.
- Admin → Marketplace → Vendor applications lists each applicant with its products. **Approve** activates the vendor,
  creates its stock location and approves its pending products. **Reject** needs a reason and keeps them hidden.

### Vendor portal (`/vendor`)

- **Catalog:** add products one at a time or upload a CSV (up to 200 rows; previewed and checked in the browser, then
  validated again on the server). Columns: `title`, `description`, `vendor_sku`, `price` (₹, GST included), `stock`,
  `consumer`, and optional `category_handle`, `brand_slug` and `attr:<key>`. A sample is in
  `storefront/public/sample-vendor-catalog.csv`.
- **Editing:** names, prices and stock levels. Rejected and suspended vendors can't edit their catalog.
- **Order inbox:** each suborder shows its items, ship-to address, stock per line and the vendor's payout.
  - **Accept** works only if stock covers every line. It deducts stock, consumes the checkout reservation and assigns
    a vendor order id.
  - **Reject** needs a reason and releases the reservation.
- **Isolation:** a vendor sees only its own products and suborders. Another vendor's suborder answers 404.

### Ownership and inventory

- Every product is linked to its vendor, and each vendor has its own stock location linked to both channels, so a
  variant has one stock level that both channels sell from.
- Checkout reserves stock per line. Portal products allow backorders, so the marketplace takes the order and the
  vendor confirms it against real stock.

## Catalog and moderation

- **Categories:** Medusa's product categories, three levels deep (71 in the seed).
- **Brands** (60 in the seed), managed in Admin → Catalog.
- **Category metadata:** GST slab and HSN code per category, inherited from the nearest ancestor (18% if none).
- **Attributes:** category-specific attribute definitions, inherited by child categories (a key can't be redefined
  lower down). Vendor uploads are validated against them. `GET /store/marketplace/products/:handle/extras` returns the
  brand, vendor, category path and specifications.
- **Moderation:** every vendor product starts `pending` and is listed only once approved in Admin → Approvals.
  Changing the title, category, brand, attributes or images of an approved product sends it back to review; price,
  stock and description changes don't. When two admins decide at once, one decision applies and the other gets 409.
- **Generated images:** products without a photo get a deterministic SVG (colours from a hash of the product key),
  uploaded once through Medusa's File module and reused.

## India market

- The **India** region uses INR with tax-inclusive prices and is the store's default region.
- **GST is simulated:** the `in` tax region holds 0, 5, 12, 18 (default) and 28% rates, each tied to a product type.
  A product's rate follows its category's GST slab. There is no CGST/SGST split or e-invoicing.
- Phone and address formats follow Indian conventions (`+91` mobile numbers, state list, 6-digit PIN) in the
  Phase 2 account pages.

## Business buyers

- Customers apply at `/account/business` with legal name, GSTIN and state.
- The GSTIN is checked for format, state code and checksum (not against the GST portal).
- Admin → Approvals approves or rejects. Approval adds the customer to the "Verified businesses" customer group.
- Business-channel checkout without verification is refused with `business_verification_required`.

## Payments

| Method | Where | Behaviour |
|---|---|---|
| Cash on delivery | Both channels | Medusa payment provider `pp_cod_cod`. Authorises the order and moves no money; capture belongs to fulfilment (Phase 3) |
| Pay by invoice | Business channel, verified businesses | Medusa system provider; nothing is charged |
| PayPal (sandbox, optional) | Both channels | The storefront captures in PayPal's sandbox popup; the backend reads the order from PayPal's API and accepts it only if it's `COMPLETED`, for exactly the cart total and currency, and bound to this cart. Refuses non-sandbox URLs. Offered only when the backend has both the client id and secret |

Any other combination is refused with `payment_method_not_allowed` before an order exists. Razorpay is planned to
replace PayPal in Phase 3.

## Buyer accounts

- Shoppers register at `/register` and sign in at `/login` with Medusa's customer auth.
- Browsing is open to everyone. Cart, checkout and orders need an account, and each shopper sees only their own.
- Order history at `/orders` and `/orders/<id>` with a status per seller package.
- The session is an HTTP-only cookie holding the Medusa JWT.

## Shopper experience (Phase 2, in progress)

- **Homepage:** featured categories, best sellers, top rated, new arrivals, featured sellers and recently viewed.
- **Search and category pages** (`/search`, `/c/<category>`): filters for category, brand, seller, price, rating,
  stock and the category's filterable attributes, with sort and pagination, all kept in the URL.
- **Product page:** gallery, brand, rating, variants, price and stock, seller card, specifications with units,
  reviews, related products and recently viewed.
- **Seller pages** (`/vendors/<code>`): profile, rating, top categories and the seller's catalog with filters.
- **Reviews:** one per shopper and product, editable and deletable, "Verified purchase" when the shopper ordered the
  product; admins can hide or restore them.
- **Wishlist** (signed in), **recently viewed** (per browser cookie), **cart grouped by seller** with move to wishlist.
- **Account:** profile, address book with a default address that prefills checkout, and business verification status.
- **Design system:** Tailwind CSS v4 scoped to the shop, shadcn-style primitives, Lucide icons, skeleton loading
  states, empty and error states, and toasts.

### Search

- A `product_search` read model in PostgreSQL with a weighted full-text document, trigram and edit-distance typo
  correction against a vocabulary, facets and sorting. Decision record: [SEARCH_SPIKE.md](SEARCH_SPIKE.md).
- A product is indexed when it's published, priced in the store currency and its seller is active.
- Product, variant, order, review and seller events reindex the affected products; a scheduled job rebuilds
  everything every 15 minutes; `npm run search:reindex` rebuilds on demand.

## Security features

See [SECURITY.md](SECURITY.md).

## Seed data

`npm run seed` creates the India region and tax rates, both channels, 71 categories, 60 brands, 15 vendors, products
with attributes and generated images (about 60, or 264 with `-- full`), customers and business applications. It's
deterministic, completes an interrupted run, and refuses to run with `NODE_ENV=production`. Demo passwords are used
only for local databases; any other database gets random passwords.
