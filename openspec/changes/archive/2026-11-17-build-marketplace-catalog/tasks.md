# Tasks: India setup and marketplace catalog (Phase 1)

Acceptance:
- Every scenario in `specs/*/spec.md` of this change is covered by a unit test, an HTTP integration test or a listed manual check.
- `backend npm run typecheck`, `npm run test:unit` and `npm run test:integration:http` pass.
- `storefront npm run typecheck`, `npm test` and `npm run build` pass.
- The legacy fixture (`seed:legacy`) and the existing checkout tests still pass.

## 1. Pure rules

- [x] 1.1 [backend] `gstin.ts` unit tests: format, unknown state code, check digit, state match, lower-case and spaces normalised.
- [x] 1.2 [backend] `catalog-ext/rules/attributes.ts`: `effectiveAttributes`, `validateAttributeValues` (required, type, options, unknown key), with unit tests.
- [x] 1.3 [backend] `catalog-ext/rules/gst.ts`: `effectiveGstSlab` (nearest ancestor, default 1800), `gstTypeName`, with unit tests.
- [x] 1.4 [backend] `catalog-ext/rules/moderation.ts`: `nextModerationState`, `productStatusFor`, `isModeratedChange`, with unit tests.
- [x] 1.5 [backend] `catalog-ext/images/generate.ts`: deterministic SVG, escaping, no active content, with unit tests.
- [x] 1.6 [backend] `checkout-rules.ts`: `cod` and `verifiedBusiness` inputs, with unit tests.
- [x] 1.7 [backend] `scripts/nexamart/rng.ts` (mulberry32), with a unit test for repeatability.
- [x] 1.8 Verify: `npm run typecheck`, `npm run test:unit`.

## 2. Modules, links and configuration

- [x] 2.1 [backend] `catalog-ext` module: models brand, category_meta, attribute_definition, product_attribute_value, product_moderation, generated_image; service; register in `medusa-config.ts`.
- [x] 2.2 [backend] `business_verification` model in the marketplace module.
- [x] 2.3 [backend] Links: brand ↔ product, vendor ↔ product, vendor ↔ stock location.
- [x] 2.4 [backend] Migrations: `npx medusa db:generate catalog-ext`, `npx medusa db:generate marketplace`, `npx medusa db:migrate`.
- [x] 2.5 [backend] COD payment provider module (`pp_cod_cod`), registered in `medusa-config.ts`.
- [x] 2.6 [backend] File module local provider with `backend_url = ${MEDUSA_BACKEND_URL}/static`.
- [x] 2.7 Verify: typecheck; the backend starts and migrates; the health HTTP test passes.

## 3. Market setup

- [x] 3.1 [backend] `ensureIndiaMarket(container)`: region India (INR, tax-inclusive price preference), GST tax region and rates, product types "GST n%", delivery location, fulfillment set, "Standard delivery", COD enabled, `store.default_region_id`. Idempotent.
- [x] 3.2 [backend] `storefront-config` returns the default region.
- [x] 3.3 [storefront] `money()` formats INR with `en-IN`; unit test.
- [x] 3.4 [e2e] HTTP test: INR cart with an 18% item totals 1180 and tax 180 (tax-inclusive), standard delivery is listed, COD completes an order in the India region; bootstrap returns the INR region.

## 4. Business verification

- [x] 4.1 [backend] Workflow `submitBusinessVerificationWorkflow` (lock on customer, 409 while pending or approved) and `reviewBusinessVerificationWorkflow` (group membership).
- [x] 4.2 [backend] Store routes POST/GET `/store/marketplace/business-verification`; admin list and review routes; middlewares and validators.
- [x] 4.3 [backend] Checkout: Business channel requires verification (`business_verification_required`); invoice needs verification.
- [x] 4.4 [backend] Legacy seed: verify the fixture's business buyers.
- [x] 4.5 [storefront] `/account/business` page and server action; payment-step COD and verification notice.
- [x] 4.6 [e2e] HTTP tests for every business-verification scenario; storefront typecheck and tests.

## 5. Taxonomy, brands and attributes

- [x] 5.1 [backend] Admin routes: brands (409 duplicate slug), attribute definitions (409 ancestor key), category meta.
- [x] 5.2 [backend] Store routes: categories with counts, category attributes, brands, product extras.
- [x] 5.3 [backend] Vendor product workflow: `price`, `category_handle`, `brand_slug`, `attributes` validated before creation; GST type from the category; brand link; attribute values.
- [x] 5.4 [storefront] Vendor forms and CSV use `price`, category, brand.
- [x] 5.5 [e2e] HTTP tests for the catalog-taxonomy scenarios.

## 6. Moderation

- [x] 6.1 [backend] `moderateProductWorkflow` (approve, reject, request changes) with status sync and compensation; vendor resubmit.
- [x] 6.2 [backend] Vendor products created `pending`; vendor approval approves pending products; edits of moderated fields re-pend; catalog locked for non-active vendors.
- [x] 6.3 [backend] Admin routes: moderation queue and actions.
- [x] 6.4 [e2e] HTTP tests for the product-moderation and vendor-portal scenarios.

## 7. Ownership and inventory

- [x] 7.1 [backend] `ensureVendorStockLocationStep` on vendor approval and in the seed; new variants stocked at the vendor location.
- [x] 7.2 [backend] `backfill-vendor-ownership` script (owner links, vendor locations, moderation rows), idempotent.
- [x] 7.3 [e2e] HTTP test: one stock pool across both channels; ownership enforced on vendor edit.

## 8. Generated images

- [x] 8.1 [backend] `ensureGeneratedImage` (upload once, reuse by key); thumbnail on vendor products without images.
- [x] 8.2 [e2e] HTTP test: same key → same URL, served as `image/svg+xml`.

## 9. NexaMart seed

- [x] 9.1 [backend] Curated data in `scripts/nexamart/data/`.
- [x] 9.2 [backend] `seed.ts` steps (market, channels, vendors, taxonomy, brands, products, customers, applications), upsert by `seed_key`, size `small|full`, refuses production.
- [x] 9.3 [backend] `retire-usd-demo` script; `package.json` scripts `seed`, `seed:nexamart`, `seed:legacy`, `retire:usd`, `backfill:ownership`.
- [x] 9.4 [e2e] Seed tests: small seed counts, second run creates nothing, refuses production.
- [x] 9.5 Manual check: full seed on the dev database; storefront shows INR products with images.
  - Dev database confirmed local (127.0.0.1:5433, medusa_poc, project PostgreSQL) and backed up first (pg_dump, restore verified: 17 vendors, 53 products, 52 orders, 10 customers).
  - `backfill:ownership` (53 owner links, 17 vendor locations, 53 moderation records), then `seed:nexamart -- full` (264 products, 15 vendors, 503 customers). Existing data kept: 52 orders before, 52 after.
  - Storefront checked in Edge: INR prices and generated images, Consumer and Business assortments, COD order (authorised, not captured), verification notice for an unverified business, invoice and COD for a verified one, `/account/business`, vendor portal moderation states.
  - `retire:usd` was not run (not requested). 48 legacy USD products stay published; the home page's first 100 products include them, so fewer NexaMart cards show until they are retired or Phase 2 paginates.

## 10. Admin, docs and regression

- [x] 10.1 [admin] "Approvals" and "Catalog" pages.
  - Checked in Edge against the dev database: rendering, pending queue with thumbnails, reject without reason (error), reject with reason, approve, status filter, business verifications, category GST/HSN and attributes, brands, duplicate brand slug (409 shown), product detail with GST type and category, no 5xx or page errors.
  - Access: admin APIs answer 401 without a session and to a shopper token; the dashboard redirects to login. (Custom staff roles are Phase 6.)
- [x] 10.2 [docs] README: Phase 1 setup, seed commands, breaking changes.
- [x] 10.3 Full regression: backend typecheck, unit and HTTP suites; storefront typecheck, tests and build.

## 11. Verification follow-ups (approved decisions round)

- [x] 11.1 [backend] Concurrent admin reviews: business-verification review and every product moderation transition run their state check and write under a lock, so the second of two concurrent decisions answers 409 (not 500).
- [x] 11.2 [e2e] HTTP regression tests: concurrent approve/reject of one business application, concurrent approvals of one product.
- [x] 11.3 [e2e] Moderation workflow test: approved product visible per channel; title, category, brand and attribute edits re-pend and hide it until re-approved; price, stock and description edits stay live.
- [x] 11.4 [docs] Image edits: rule implemented and unit-tested; actual image editing deferred to Phase 4 (vendor uploads).
- [x] 11.5 [e2e] Security: Store API expansion of the product's vendor link (`*vendor`, `vendor.metadata`, `vendor.commission_rate`, `vendor.adapter_config`, `vendor.stock_location`) and brand link reveals no vendor record or economics.
- [x] 11.6 Phase 1 HTTP specs with Redis (`REDIS_URL`): India market, business verification, catalog, seed, security.
- [x] 11.7 [e2e] Playwright demo (`e2e/demo.spec.ts`) updated for Phase 1 (moderation wording, business verification step, configurable URLs and screenshot folder) and passing on an isolated legacy stack.
- [x] 11.8 [storefront] Order page labels COD orders; vendor portal header uses the storefront brand; portable sample CSV plus an India sample.
- [x] 11.9 [backend] `retire:usd -- undo`: retirement records each product's previous status and deactivated offers; undo restores them (HTTP-tested).
