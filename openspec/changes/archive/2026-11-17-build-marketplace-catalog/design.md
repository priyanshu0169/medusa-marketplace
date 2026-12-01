# Design: India setup and marketplace catalog (Phase 1)

## Context

- **Phase 0 is archived and committed.** Payment rules are server-side (`allowedPaymentMethods`), shopper views carry no economics, there are rate limits, a demo mode and Docker Compose.
- **The catalog today:**
  - 11 legacy USD products, created by `seed-marketplace.ts` and by `createVendorProductsWorkflow`, with one shared "Marketplace warehouse" location.
  - Buyer price = reference × 1.10 (`pricing.ts`).
  - Ownership through `vendor_offer` ↔ variant and `product.metadata.vendor_code`.
  - Vendor approval publishes all of the vendor's products.
- **Approved decisions:** D2 (vendor-set price, commission rules later), D3 (India/INR/simulated GST), D4 (Consumer + Business with verification), D11 (Search spike in Phase 2), D12 (deterministic generated images through the File module).
- **Medusa 2.22 facts relied on (checked in the installed packages):**
  - Tax rate rules can reference `product_type`.
  - The store has `default_region_id`.
  - Cart completion checks and reserves inventory at location levels whose stock location is linked to the cart's sales channel (`core-flows/cart/utils/prepare-confirm-inventory-input`).
  - The local File provider names files `Date.now()-<name>`, so names alone are not deterministic.
  - Neither `sharp` nor Faker is installed.

## Goals / Non-Goals

**Goals:** every item in the proposal, delivered in testable increments (§Implementation order), without breaking existing flows or the legacy HTTP fixture.

**Non-Goals:** storefront redesign and search UI (Phase 2), the vendor portal app and vendor image upload (Phase 4), COD capture and fulfilment (Phase 3), commission rules (Phase 5).

## Decisions

### 1. Market setup with native Medusa features
- **Region:** "India" (`inr`, country `in`, `automatic_taxes: true`) created by the NexaMart seed and set as `store.default_region_id`.
  - Store currencies: INR (default), plus USD kept for the legacy fixture.
  - The **currency** price preference `{attribute: "currency_code", value: "inr", is_tax_inclusive: true}` makes INR prices tax-inclusive. Medusa applies a region preference only to prices that carry a `region_id` rule, and vendor prices are currency prices. The store workflow rewrites every currency preference, so the setup passes each one explicitly.
- **GST:** tax region `in` with five rates: "GST 18% (simulated)" as the default, plus 0, 5, 12 and 28% with `rules: [{reference: "product_type", reference_id: <type id>}]`.
  - Product types are "GST 0%", "GST 5%", "GST 12%", "GST 18%" and "GST 28%".
  - The catalog workflow sets a product's type from its category's effective GST slab (decision 4).
  - No custom tax provider: CGST/SGST vs IGST is a split of the same total, needed only on invoices (Phase 3), and depends on the vendor's and buyer's states.
- **Default region:** `GET /marketplace/storefront-config` reads `store.default_region_id`, falling back to the first region. The storefront's `money()` uses `Intl.NumberFormat("en-IN", {style:"currency", currency})` for INR.
- **Delivery:**
  - A "NexaMart delivery" stock location holds the fulfillment set "India delivery" (service zone `in`) and the free shipping option "Standard delivery".
  - It is linked to both sales channels, so the options list for any INR cart.
  - Vendor stock lives in vendor locations (decision 6); shipping per vendor comes in Phase 3.
- **COD:**
  - A provider module `src/modules/cod` (identifier `cod`, id `pp_cod_cod`).
  - `authorizePayment` returns `AUTHORIZED` with `{method: "cod"}`; `capturePayment` is not called at checkout; `cancelPayment` and `refundPayment` record without moving money.
  - It is enabled only in the India region.
  - `allowedPaymentMethods` gains `cod` when the cart's region has `pp_cod_cod`.
  - The checkout body adds `{method: "cod"}` with no other fields (zod strips extras).
  - The order view's `paymentSummary` reports `method: "cod"`.

### 2. Business verification
- **Model:** `business_verification` in the `marketplace` module: `customer_id` (indexed, not unique, because rejected customers may reapply), `legal_name`, `gstin`, `state_code`, `status` (`pending`/`approved`/`rejected`), `note`, `reviewed_by`, `reviewed_at`.
  - Uniqueness of an open application is enforced in the workflow under a lock on the customer id. Two parallel submits must not both pass.
- **GSTIN rules:** in the pure `gstin.ts` (already written, unit-tested): format, state code, base-36 check character, state match.
- **Approval:**
  - Adds the customer to the customer group "Verified businesses", found by `metadata.marketplace_group = "verified_business"` or created on first use. It uses the native `linkCustomersToCustomerGroupWorkflow`.
  - Rejection removes the membership.
- **Checkout:** before payment rules, a Business-channel cart requires the customer to be in that group (`query.graph` on `customer.groups`). Otherwise the response is 400 `business_verification_required`.
  - `allowedPaymentMethods` gains a `verifiedBusiness` input: invoice needs both the business channel and verification.
- **Legacy fixture:** the seed puts its two business buyers in the group, so the existing HTTP tests keep paying by invoice.

### 3. Catalog-ext module
New module `src/modules/catalog-ext` (`CATALOG_EXT_MODULE`), which owns:

| Model | Fields | Constraints |
|---|---|---|
| `brand` | name, slug, description, is_active | slug unique |
| `category_meta` | category_id, hsn_code, gst_rate_bps, is_featured | category_id unique; gst_rate_bps ∈ {0, 500, 1200, 1800, 2800} |
| `attribute_definition` | category_id, key, label, type, unit, options (json), is_required, is_filterable, sort | unique(category_id, key) |
| `product_attribute_value` | product_id, attribute_definition_id, value_text, value_number, value_boolean | unique(product_id, attribute_definition_id) |
| `product_moderation` | product_id, vendor_id, status, reason, submitted_at, reviewed_at, reviewed_by | product_id unique |
| `generated_image` | key, file_id, url | key unique |

- **Links:** `brand` ↔ product (one brand per product, `isList` on the brand side), `vendor` ↔ product (one owner), `vendor` ↔ stock location (one each).
  - Category records are referenced by id; the category tree is native.
- **Pure rules** (`src/modules/catalog-ext/rules/`), each unit-tested:
  - `effectiveAttributes(categoryChain, definitions)`;
  - `validateAttributeValues(effective, input)`, which returns typed rows or errors;
  - `effectiveGstSlab(categoryChain, metas)`;
  - `nextModerationState(current, action)`;
  - `productStatusFor(moderation)`.

### 4. Taxonomy behaviour
- **Category chain:** the category plus its ancestors, through `parent_category_id`, loaded once per request.
- **GST slab:** the nearest `category_meta` up the chain, else 1800 bps. It maps to product type "GST n%".
- **Child keys:** an attribute key defined on an ancestor can't be redefined on a child (409), so effective sets never conflict.
- **Validation:** happens in the vendor and admin create/edit workflows before `createProductsWorkflow` runs. A failure creates nothing.

### 5. Moderation
- **States:** `draft → pending` (submit), `pending → approved | rejected | changes_requested` (admin), and `rejected | changes_requested | draft → pending` (vendor resubmit).
- **Re-review:** an approved product goes back to `pending` when a moderated field changes (title, category, brand, attributes, images).
- **Product status:** `approved` → `published`, `pending` → `proposed`, `rejected` → `rejected`, otherwise `draft`.
  - Applied with `updateProductsWorkflow` in the same workflow as the moderation update; compensation restores both.
- **Initial state:** vendor products are created `pending`.
- **Vendor approval:** `reviewVendorWorkflow` approves the vendor's `pending` products (bulk).
  - The old behaviour of publishing drafts is kept for the legacy fixture, whose backfilled records are `pending` while the vendor is onboarding.
- **Trade-off:** re-review takes an approved product out of the store until approved again. Staged edits that keep the live version visible are deferred to Phase 4.

### 6. Vendor ownership and inventory
- **New vendors:** `ensureVendorStockLocationStep` creates a stock location "<vendor name>" with the vendor's address and links it to the vendor and to both marketplace sales channels. It runs on vendor approval and in the seed.
- **New variants:** each gets one inventory level, at its vendor's location.
- **Legacy products:** keep their levels at "Marketplace warehouse". The backfill links owners and creates vendor locations, but doesn't move stock (moving levels with reservations is risky and unnecessary for the fixture).
- **One stock pool:** sharing is guaranteed by construction (one level, one location linked to both channels) and tested over HTTP.
- **Ownership** is checked through the vendor ↔ product link in new routes. Existing routes keep the offer check.

### 7. Prices (D2, catalog side)
- `VendorProductInput.price` (major units, tax-inclusive) replaces `reference_price`. The variant price is set in the store's default region currency.
- `vendor_offer.reference_price` is set to the same value. It becomes the commission base: `allocateLine(unitPrice, referencePrice = price, rate)` gives payout `price × (1 − rate)` and fee `price × rate`, which is D2's percentage commission on the selling price until Phase 5's rules.
- `buyerPriceFromReference` stays only in the legacy fixture seed, so the $110/$90/$20 tests keep passing.

### 8. Generated images
- **Generator:** `src/modules/catalog-ext/images/generate.ts` is pure.
  - FNV-1a hash of the key drives the hue pair, the pattern (stripes, dots or waves) and the angle.
  - It draws an 800×800 SVG with a gradient background, a pattern layer, the category label and the wrapped title (at most 3 lines, 22 characters per line, ellipsis).
  - All text is XML-escaped. No `<script>`, `<foreignObject>`, `href`/`xlink:href` or `on*` attributes; a unit test asserts this.
- **Upload:** `ensureGeneratedImage(container, {key, title, category})` looks up `generated_image` by key. If it is missing, it uploads with `uploadFilesWorkflow` (`mimeType: image/svg+xml`, `access: public`) and stores the file id and URL.
- **File module:** configured with the local provider and `backend_url = ${MEDUSA_BACKEND_URL}/static`, so URLs point at port 9100 rather than the provider's 9000 default.
- **Product:** the URL becomes the thumbnail and first image.
- **Image key:** the product's seed key, or `vendor:<code>:<sku>` for vendor products without an image.

### 9. Store and admin APIs

| Route | Notes |
|---|---|
| `GET /store/marketplace/categories` | Active, public categories (native) plus counts. Counts come from published products whose `sales_channels` include the publishable key's channel, computed in memory. That's acceptable for under 1,000 products; the Index module or Search (D11) replaces it in Phase 2 |
| `GET /store/marketplace/categories/:handle/attributes` | Effective definitions |
| `GET /store/marketplace/products/:handle/extras` | The product must be published, in the channel, and have an active vendor; otherwise 404 |
| `GET /store/marketplace/brands` | Active brands |
| `POST/GET /store/marketplace/business-verification` | Customer |
| `/admin/marketplace/brands`, `/attribute-definitions`, `/category-meta/:category_id`, `/products/moderation`, `/products/:id/moderation`, `/business-verifications`, `/business-verifications/:id/review` | Admin auth, zod validation. Staff permissions come in Phase 6 |

### 10. Seed: `src/scripts/nexamart/`
- **Generator:** `rng.ts` (mulberry32 with seed 20261112).
- **Curated data:**
  - `data/` holds states and cities (20 states), first and last names, vendors (15), categories (≥40, with HSN, GST slab and attribute definitions per leaf family), brands (60) and product templates per leaf.
  - Templates combine models, specs and price bands, for example laptop RAM 8/16/32 GB at ₹35k–₹1.2L.
- **Steps (`seed.ts`), each idempotent by `metadata.seed_key`:**
  1. Market setup.
  2. Channels and publishable keys (reuse existing ones by `metadata.marketplace_channel`).
  3. Vendors with logins (demo-password policy) and locations.
  4. Taxonomy and brands.
  5. Products, in batches of 20 through the vendor product workflow: attributes, images, moderation state, stock.
  6. Customers (500 full, 40 small; no logins except 3 demo shoppers), with business applications in every status.
- **Safety:**
  - Refuses `NODE_ENV=production`.
  - Prints a per-kind summary (`created`, `existing`, `repaired`).
  - `npm run seed:nexamart -- small|full` (a positional word: `medusa exec` rejects unknown flags); small creates about 60 products.
- **Scripts:** `npm run seed` → `seed:nexamart`; `npm run seed:legacy` keeps `seed-marketplace.ts` (the HTTP fixture, still USD).
- **USD retirement:** `src/scripts/retire-usd-demo.ts`, idempotent.

### 11. Storefront (minimal; the redesign is Phase 2)
- **Money:** formatted with `en-IN` for INR (`src/lib/medusa.ts`, `money()`).
- **Business application:** `/account/business` is a Server Component page. Its form posts to a server action that calls the store API; errors and notices use `?error=` / `?notice=`, as the existing pages do.
  - The forms guide read for this is `storefront/node_modules/next/dist/docs/01-app/02-guides/forms.md`.
- **Payment step:** gains COD and a verification notice for unverified Business customers. The cart page passes `codAvailable` and `verifiedBusiness` from the context.
- **Vendor forms and CSV:** `price` instead of `reference_price`, plus category and brand selects fed by the store APIs. The sample CSV is updated.

### 12. Admin extension
UI routes under "Marketplace":
- **Approvals:** product moderation queue and business verifications, with approve, reject and request changes.
- **Catalog:** brands, attribute definitions per category, category GST and HSN.

They use `@medusajs/ui` tables and toasts, as `admin/routes/marketplace/page.tsx` does.

## Cross-layer impact
- **New endpoints:** see decision 9. All responses exclude economics.
- **BREAKING changes:** listed in the proposal with their callers.
- **Old storefront deployed:** keeps working for browsing and Consumer checkout on USD data. Business checkout needs a verified customer; the legacy fixture seed verifies its business buyers.
- **Caching:** none of the new store routes is cached. Phase 2 adds revalidation where useful.
- **Loading, empty and error states:**
  - The business page shows "No application yet", the form, and a status card.
  - The payment step shows the verification notice.

## Cart / checkout considerations
| Concern | Decision |
|---|---|
| Region and currency | Carts in the India region are INR and tax-inclusive |
| Channel | The Business channel needs verification |
| Payment | COD authorise-only (India), invoice (verified Business), PayPal (USD fixture, when verifiable) |
| Shipping | The single free option |
| Partial failure | Unchanged |
| Double submission | Unchanged (Phase 0 rate limit plus completed-cart check) |

## Payment changes
- COD moves no money. Its amount comes from Medusa's payment session, and nothing from the client is used.
- Duplicate checkout of a completed cart is refused, as before.
- Never logged or returned: no new secrets are involved.

## Data model changes
- New module tables and a new marketplace table: migrations generated with `npx medusa db:generate catalog-ext` and `npx medusa db:generate marketplace`, then `db:migrate`.
- Links are synced by `db:migrate`.
- **Existing rows:** the backfill script creates owner links, vendor locations and `product_moderation` rows (published products → `approved`, drafts of onboarding vendors → `pending`).
- **Rollback:** code rollback leaves unused tables, which is harmless. No column is dropped. `retire-usd-demo` only unpublishes and tags, and can be undone by republishing.

## Risks / Trade-offs

| Risk | Mitigation |
|---|---|
| Tax-inclusive INR plus product-type tax rules behave unexpectedly in Medusa 2.22 | An HTTP test asserts cart total 1180 and tax 180 for an 18% item before building on it |
| Store category counts computed in memory | Bounded by catalog size; replaced in Phase 2 |
| Re-review hides approved products | Documented trade-off (decision 5) |
| Generated SVGs are served by the backend's `/static` | Generator output is constrained (no script or external references); vendor uploads (Phase 4) will be raster-only |
| Seeding 250+ products through workflows is slow on this disk | Batches, progress output, the small size for daily work |
| Legacy fixture vs India seed divergence | Both kept; HTTP tests use small in-test fixtures for new behaviour |

## Implementation order
1. Pure rules and their unit tests: GSTIN (done), attributes, GST slab, moderation transitions, image generator, payment rules extension, rng.
2. `catalog-ext` module, links, migrations; COD provider; File module config.
3. Market setup helper (region, tax, shipping, default region) + bootstrap default region + money format, with an HTTP test for INR tax-inclusive totals.
4. Business verification model, workflow, routes, checkout rule, storefront page + payment step, with HTTP tests.
5. Taxonomy routes (brands, attributes, category meta) + validation in the vendor product workflow + extras/categories store routes, with HTTP tests.
6. Moderation workflow and routes, vendor approval bulk, re-review, vendor edit lock (S8), with HTTP tests.
7. Ownership links + vendor locations + backfill, and the one-stock-pool HTTP test.
8. Images (generator → upload → thumbnail), with HTTP test.
9. NexaMart seed (small, then full) + retire-usd-demo, with seed tests (idempotency, counts).
10. Admin pages; README; full regression.

## Implementation notes (recorded during apply)
- **Vendor metadata:** `vendor` gained a nullable `metadata` JSON column (migration). Seeded vendors carry `demo` and `seed_key` like other records, plus the city and state until the vendor profile exists.
- **409 responses and concurrent reviews:** an error class thrown inside a workflow step doesn't survive the workflow engine, so routes check the state before running the workflow. The check and the workflow run under a lock from Medusa's locking module (Redis-backed when `REDIS_URL` is set): `business-verification-review:<id>` for business reviews and `product-moderation:<product id>` for every moderation transition. Of two concurrent decisions, the second waits, finds the record already decided and answers 409. HTTP regression tests cover both.
- **Image edits:** the rule that changing a product's images needs re-approval is implemented and unit-tested (`changedModeratedFields`), but Phase 1 has no API to change product images: vendor image upload is deferred to Phase 4, where this rule applies.
- **Store link expansion:** products now link to their vendor and brand. Medusa's Store API refuses or omits `fields=*vendor` (and `vendor.commission_rate`, `vendor.metadata`, `vendor.adapter_config`, `vendor.stock_location`), so the vendor record and its `metadata` stay admin-only. The security spec asserts this.
- **Fictional brands:** the seed uses 60 fictional brand names, so demo products can't pass for real branded goods.
- **`npm run seed`** now runs the NexaMart seed. The hosted Render demo keeps the legacy data (`DEPLOY-RENDER.md` uses `seed:legacy`).
- **Bootstrap `payments`** gains `cod` (the default region offers COD), and `paypal` also requires the region to offer PayPal.
- **Vendor products** are stocked at the vendor's own location from the first upload (created on demand, not only on approval), with backorders allowed for portal vendors as before; seeded products don't allow backorders, so stock 0 means sold out.

## Approved decisions (2026-11-16)
1. **COD in Phase 1.** COD authorises the order and doesn't mark it paid. The payment stays authorised until cash collection is confirmed during fulfilment in Phase 3.
2. **Strict re-approval.** Material edits (title, category, brand, attributes, images) of an approved product take it out of the store until re-approved. Versioned edits that keep the approved version live may be considered in Phase 4.
3. **Seeds.** `npm run seed` runs the NexaMart India dataset; `npm run seed:legacy` keeps the USD demo for the hosted Render deployment. Production never seeds automatically: Render's build only migrates, and the NexaMart seed refuses `NODE_ENV=production`.
4. **`vendor.metadata`.** Optional, added by an additive migration. No vendor, store or admin route returns it, and the Store API can't expand it through the product link.

## Open Questions
- None blocking.
