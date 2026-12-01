# Proposal: India setup and marketplace catalog (Phase 1)

> Status: **approved scope** (D2, D3, D4, D11, D12 approved on 2026-11-12). This change covers all of Phase 1.
> It takes over the Phase 1 parts that revision 2 had placed in `expand-vendor-management` (vendor ↔ product
> ownership, per-vendor stock locations) and `seed-nexamart-demo-data-and-analytics` (catalog seed).

## Why

The marketplace still runs on 11 US medical-supply products in USD:
- one shared stock location;
- products with no category, brand, attributes or images;
- no per-product approval;
- a buyer price computed as a 10% markup on a vendor reference price.

NexaMart needs an India-first catalog that:
- shoppers can browse by category;
- admins approve product by product;
- vendors own and price in INR;
- comes with realistic, repeatable demo data.

Everything later builds on it: the storefront (Phase 2), checkout (3), the vendor portal (4) and money (5).

## What Changes

- **India market (D3):**
  - An India region in INR with tax-inclusive price preferences, made the store's default region.
  - Free standard delivery within India.
  - **Simulated GST** using Medusa's native tax module:
    - one tax region `in` with GST rates of 0, 5, 12, 18 and 28%, chosen per product through a product type per GST slab;
    - every rate is named "(simulated)";
    - CGST/SGST vs IGST splitting is display logic for later invoices, not part of tax calculation.
  - `GET /marketplace/storefront-config` returns the store's default region instead of the first region.
  - The storefront formats money as INR (`en-IN`, ₹).
- **Sales channels and business verification (D4):**
  - Consumer stays the default channel; Business stays available.
  - Customers apply for business verification with legal name, GSTIN (format and checksum validated) and state.
  - Admins approve or reject the application. Approval adds the customer to the native customer group "Verified businesses".
  - Checkout in the Business channel and pay by invoice are allowed only for verified business customers (server-side, extending S2).
- **Cash on delivery, authorise-only:** a minimal COD payment provider so INR orders can be placed in the Consumer channel, where PayPal can't take INR (D10).
  - Capture on delivery arrives with fulfilment in Phase 3.
  - This pulls an approved D10 item forward by one phase so existing checkout keeps working on INR data; see Decisions.
- **Taxonomy:**
  - Categories and subcategories are Medusa product categories (3 levels).
  - `category_meta` holds per-category data: HSN code, GST slab, featured flag.
- **Brand management:** a `brand` model linked to products, with admin create, update and deactivate.
- **Category-specific, extensible attributes:**
  - `attribute_definition` per category (text, number, boolean, enum; unit; options; required; filterable).
  - Definitions are inherited by subcategories.
  - `product_attribute_value` stores typed values per product.
  - Vendor and admin input is validated against the effective definitions.
- **Vendor ownership and inventory:**
  - A module link vendor ↔ product (one owner per product) and vendor ↔ stock location (one location per vendor, linked to both sales channels).
  - One inventory level per variant at its vendor's location, shared by both channels, so stock is never duplicated.
  - Existing products and vendors are backfilled.
- **Product approval workflow:**
  - `product_moderation` per product with states `draft → pending → approved | rejected | changes_requested`, with reasons. Medusa `product.status` mirrors it.
  - Products of active vendors now wait for approval.
  - Approving a vendor application also approves the products submitted with it, so the existing onboarding flow is unchanged.
  - Editing a moderated field (title, category, brand, attributes, images) of an approved product sends it back to `pending`.
- **Vendor-set prices (D2, catalog side):**
  - Vendors enter the INR selling price (`price`), and the 10% markup is removed from product creation and editing.
  - Until commission rules arrive in Phase 5, the commission base is the selling price at the vendor's rate.
- **Deterministic generated product images (D12):**
  - An SVG generated from the product's category and title, with colours and pattern derived from a hash.
  - It is uploaded once through Medusa's File module and reused by key through the `generated_image` table.
  - It becomes the product thumbnail. Vendor uploads arrive with the vendor portal (Phase 4).
- **Store APIs for the catalog:**
  - `GET /store/marketplace/categories` (tree with counts);
  - `GET /store/marketplace/categories/:handle/attributes` (effective definitions);
  - `GET /store/marketplace/products/:handle/extras` (brand, vendor card, specifications, category path);
  - `GET /store/marketplace/brands`.
  - Search UI comes in Phase 2 (D11 spike).
- **Admin API and extension:**
  - Moderation queue, brands, attribute definitions, category metadata, business verifications.
  - A Medusa Admin "Catalog" page and an "Approvals" page (D6).
- **Seed (repeatable and safe):**
  - `npm run seed:nexamart -- small|full`, an India dataset:
    - 15 vendors in every status, each with a stock location;
    - 40+ categories with GST slabs and attributes, and 60 brands;
    - 250+ products (full) with variants, attributes, images, low and out-of-stock items, and every moderation state;
    - customers, including business applicants.
  - Deterministic (seeded generator, curated Indian names, cities and states) and idempotent (upsert by `metadata.seed_key`).
  - Refuses `NODE_ENV=production`, and uses the Phase 0 demo-password policy.
  - `npm run seed` points to it. The old Meridian data stays available as `npm run seed:legacy`, the HTTP test fixture.
- **USD retirement:** `retire-usd-demo` unpublishes the old USD demo products and marks them, their vendors' offers and the USD region `metadata.retired`. Existing orders are kept.
- **BREAKING:**

  | Change | Callers |
  |---|---|
  | `POST /vendors/me/products` and CSV take `price` (INR, tax-inclusive) instead of `reference_price`, plus optional `category_handle`, `brand_slug` and `attributes` | Storefront vendor actions and pages, CSV component and sample CSV, HTTP onboarding test |
  | `POST /vendors/me/products/:offer_id` takes `price` | Storefront vendor actions and pages |
  | `GET /marketplace/storefront-config` `region` is the store's default region | Storefront `getContext` (same shape) |
  | Products added by an active vendor are created `pending` (not published) | Vendor portal message; README |
  | Checkout in the Business channel requires a verified business customer (400 `business_verification_required`) | Storefront payment step; HTTP tests (the fixture's business buyers are verified by the seed) |

## Capabilities

### New Capabilities
- `market-setup`: India region, INR, simulated GST, default region, delivery, COD authorise-only.
- `business-verification`: application, GSTIN validation, review, customer group, checkout rule.
- `catalog-taxonomy`: categories, category metadata, brands, category-specific attributes.
- `product-moderation`: approval states, transitions, visibility.
- `product-images`: deterministic generated images and reuse.
- `demo-data`: the India seed, safety rules, USD retirement.

### Modified Capabilities
- `storefront-channels`: bootstrap returns the default region (INR).
- `vendor-onboarding`: vendor-set INR prices; taxonomy fields; products of active vendors go through moderation; application approval approves its products.
- `vendor-portal`: price instead of reference price; edits limited to active vendors (audit finding S8); moderated-field edits re-enter review.
- `catalog`: listing requires approval; stock is shared across channels; the seeded demo products move to the legacy fixture.
- `checkout`: payment and channel rules for COD, invoice and business verification.

## Impact

- **Actors:** anonymous and customer (browse, business application), vendor (pricing, taxonomy, moderation), admin (moderation, taxonomy, verification).
- **Channels:** both (business verification rule).
- **Backend:**
  - New module `catalog-ext` (brand, attribute_definition, product_attribute_value, product_moderation, category_meta, generated_image) with migrations.
  - `marketplace` module: `business_verification` model and migration.
  - Links: brand ↔ product, vendor ↔ product, vendor ↔ stock_location.
  - COD payment provider; File module provider configuration.
  - Workflows: moderate product, submit product, review business verification, create vendor products (extended), ensure vendor stock location.
  - Routes as listed above, plus admin routes.
  - Scripts: `nexamart/` seed, `retire-usd-demo`, `backfill-vendor-ownership`.
- **Storefront:**
  - INR money formatting.
  - `/account/business` application page.
  - Business-checkout notice for unverified customers.
  - Vendor product forms and CSV with `price`.
- **Admin extension:** Catalog page (brands, attributes, category metadata) and Approvals page (products, business verifications).
- **README:** setup with `seed:nexamart`, the India market, legacy seed, catalog administration.
- **Touches checkout, payment** (COD, business rule), **inventory** (stock locations) **and authentication** (customer-group based rule). `design.md` is required.

## Out of Scope

- Search, filters and listing UI, homepage, storefront redesign (Phase 2; the D11 spike happens there).
- Vendor image uploads and the separate vendor portal app (Phase 4).
- COD capture, fulfilment, pincode serviceability (Phase 3).
- Commission rules, ledger, payouts (Phase 5).
- Product/offer separation (several vendors per product).
- Staged edits that keep the old version live while a change is reviewed.
- Real GST compliance, e-invoicing and TCS/TDS.
- Any AI infrastructure. Catalog data stays reachable through the documented Store APIs for the future chatbot.
