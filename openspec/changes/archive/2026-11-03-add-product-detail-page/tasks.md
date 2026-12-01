# Tasks

Groups 1–5 don't depend on `improve-storefront-error-handling`. Group 6 does (task 6.1).

## 1. Backend: seed and order view

- [x] 1.1 [backend] In `src/scripts/seed-marketplace.ts`, give `DemoProduct` an optional `option` (`{ title, values }`) and `variants` (`{ value, vendor_sku, reference_price, stock? }`). Products without `variants` keep the single "Pack: Standard" variant with today's SKU, price and stock. Verify `npm run typecheck` passes
- [x] 1.2 [backend] Extract `createDemoCatalogProducts(container, input)` from `seedMarketplace`. It creates the products, one vendor offer and link per variant (all variants, not `variants[0]`), and inventory levels only for the inventory items it created. Call it from `seedMarketplace` and keep its return value unchanged (`region`, `businessChannel`, `consumerChannel`, `apiKeys`, `vendors`, `products`, `northwind`); the HTTP test reads `seed.products` and `seed.apiKeys`. Verify `npm run typecheck` passes
- [x] 1.3 [backend] Add the two demo products to `DEMO_PRODUCTS`, with buyer prices from `buyerPriceFromReference`:
  - "Vinyl Exam Gloves, Box of 100": Apex; Size Small / Medium / Large; SKUs `APX-VGL-S`, `APX-VGL-M`, `APX-VGL-L`; reference $9 / $9 / $10; stock default / 6 / 0; Business and Consumer
  - "Exam Room Step Stool": Brightline; Steps "One step" / "Two steps"; SKUs `BRT-STP-1`, `BRT-STP-2`; reference $40 / $55; Business only

  Verify `npm run typecheck` passes
- [x] 1.4 [backend] Add `src/scripts/seed-variant-products.ts`. It:
  - resolves the channels by `metadata.marketplace_channel`, the default shipping profile, the store's default stock location and the vendors by code;
  - creates missing demo products through `createDemoCatalogProducts`;
  - for existing ones, checks each variant by SKU and creates a missing vendor offer, link or inventory level;
  - reports a variant missing from an existing product without creating it;
  - logs each creation or repair, or "nothing to add";
  - exits with a clear message if a vendor or channel is missing.

  Verify against the running dev database:
  - `npx medusa exec ./src/scripts/seed-variant-products.ts` reports 2 products created;
  - a second run reports nothing to add;
  - `http://localhost:9100/app` → Products shows each product once, with 3 and 2 variants.
- [x] 1.5 [backend] In `src/modules/marketplace/__tests__/group-by-vendor.unit.spec.ts`, add a test: Small × 1 and Medium × 2 of one product, both from Apex (unit price $9.90, reference $9.00, commission 10%), form **one** suborder with two lines. Assert:
  - the Medium line has payout $16.20 and fee $3.60 on a $19.80 total;
  - the suborder total is $29.70;
  - payouts + fees equal the item total in cents.

  Verify `npm run test:unit` passes
- [x] 1.6 [backend] In `integration-tests/http/marketplace-checkout.spec.ts`, assert:
  - `GET /store/marketplace/offers` lists the five new variants once each with their own `vendor_sku`;
  - the Business Store API returns Vinyl Exam Gloves with variant prices 9.9 / 9.9 / 11 and Medium `inventory_quantity` 6;
  - running the `seed-variant-products` logic on the seeded test database reports nothing to add;
  - after deleting one new variant's offer link, a rerun recreates it, and the variant appears in the offers response again.

  Verify `npm run test:integration:http` passes (postgres running)
- [x] 1.7 [backend] In `src/api/utils/marketplace-order-view.ts`:
  - add `items.id` and `items.variant_title` to the native order fields;
  - add `variant_title` (string or null) to each suborder item by matching `line_item_id`.

  In the HTTP test:
  - place an order containing Vinyl Exam Gloves Medium × 2 and assert its item has `variant_title` "Medium" and `line_total` 19.8;
  - assert a Nitrile Exam Gloves item has `variant_title` "Standard";
  - assert another customer still gets 404.

  Verify `npm run typecheck` and `npm run test:integration:http` pass
- [x] 1.8 [docs] In README.md:
  - add the one-off command `npx medusa exec ./src/scripts/seed-variant-products.ts` to the setup section for databases seeded before this change;
  - update the seeded product counts at "4 of the 9 seeded products" and "9 products" to 5 of 11 and 11.

  Verify the command matches the script path and both counts are updated

## 2. Shared product rules

- [x] 2.1 [storefront] Add `src/lib/product.ts` with the functions from design.md decision 2:
  - `sellableVariants` (offer **and** calculated price);
  - `variantAvailability` (label, buyable, max quantity; `LOW_STOCK_THRESHOLD = 10`, `MAX_LINE_QUANTITY = 99`; no raw count above the threshold);
  - `pickVariant` (the notice is built only from the chosen variant's title);
  - `representativeVariants(sellable, vendorCode?)`;
  - `variantLabel(title)`.

  Use type-only imports, no `@/` aliases and no non-erasable TypeScript syntax. Verify `npm run typecheck` passes
- [x] 2.2 [storefront] Add `src/lib/product.test.ts` (`node:test` and `node:assert`, importing `./product.ts`). Set `allowImportingTsExtensions: true` in `tsconfig.json` and add `"test": "node --test src/lib/*.test.ts"` to `package.json`. Cover:
  - the default selection;
  - a `?variant=` that is unknown, belongs to another product or isn't sellable, plus `<script>alert(1)</script>`, asserting the notice doesn't contain it;
  - a product whose only sellable variant is the last;
  - offer-less and price-less variants;
  - each availability row in the decision 2 table and the 99 cap;
  - the supplier-filtered representative;
  - `variantLabel` for "Medium", "Standard" and null.

  Verify `npm test` and `npm run typecheck` pass
- [x] 2.3 [storefront] Extend `src/components/add-to-cart.tsx` with optional `maxQuantity`, `disabled` and `disabledLabel`. The stepper and typed value clamp to `maxQuantity`, and when disabled the button shows `disabledLabel`. Existing callers are unchanged. Verify `npm run typecheck` passes, and on `/` a single-variant card still adds to cart with the "Added to cart" notification

## 3. Catalog listing

- [x] 3.1 [storefront] In `src/app/(shop)/page.tsx`:
  - list a product when `sellableVariants` isn't empty;
  - take the card's price and supplier from `representativeVariants`, passing the active `?vendor=` filter;
  - match the supplier filter on any sellable variant.

  Verify manually on `http://localhost:8000/`:
  - Business lists Vinyl Exam Gloves and Exam Room Step Stool;
  - Consumer lists Vinyl Exam Gloves but not the step stool;
  - `/?vendor=apex` lists Vinyl Exam Gloves with "Sold by Apex Clinical Supply".

  On a fresh seed, the counts are 11 and 5.
- [x] 3.2 [storefront] Make each card's tile and title a link to `/products/<handle>`. For products with 2 or more sellable variants, show "From <lowest price>" and a "Choose options" link button instead of `AddToCart`; keep the `product-card` hook. Add the styles to `globals.css`. Verify manually:
  - the Vinyl Exam Gloves card shows "From $9.90" and "Choose options";
  - clicking Nitrile Exam Gloves' title opens `/products/nitrile-exam-gloves-box-of-100`;
  - `npm run typecheck` passes

## 4. Product detail page

- [x] 4.1 [storefront] Add `src/app/(shop)/products/[handle]/page.tsx`. It:
  - uses a React `cache()` loader that calls `sdk.store.product.list({ handle, region_id, limit: 1, fields })` and the offers endpoint in parallel;
  - filters offers to the product's variants;
  - calls `notFound()` when the product is missing or has no sellable variant;
  - picks the initial variant from the awaited `searchParams.variant` with `pickVariant`;
  - renders the title, description, the thumbnail (falling back to the first image) or the initials tile, and the fallback notice.

  Add `generateMetadata` with the title "<product> · <tenant name>", and a generic title when the product is missing. Verify:
  - `http://localhost:8000/products/nitrile-exam-gloves-box-of-100` shows "$13.20" and "Sold by Apex Clinical Supply";
  - the browser tab shows the product title;
  - `npm run typecheck` passes
- [x] 4.2 [storefront] Add `src/components/product-purchase.tsx` (Client Component). It:
  - shows option groups that disable values with no matching sellable variant;
  - shows the selected variant's price, "Sold by" and availability label;
  - renders `AddToCart` with `key={variantId}`, `maxQuantity`, `disabled` and `returnTo="/products/<handle>?variant=<id>"`;
  - calls `window.history.replaceState` on selection.

  The props carry availability labels and capped maxima only. Verify manually on Vinyl Exam Gloves:
  - Small → Large changes "$9.90" to "$11.00" without a reload;
  - Large shows "Out of stock" with Add to cart disabled;
  - Medium shows "Only 6 left", and typing 50 becomes 6;
  - Small with 500 typed becomes 99;
  - the URL shows `?variant=`, and Back leaves the page;
  - view-source on Small doesn't contain "1000000" (its seeded stock)
- [x] 4.3 [storefront] Add `src/app/(shop)/products/[handle]/not-found.tsx` ("We couldn't find that product", with a link to `/`). Verify manually that the same page shows for each of:
  - `/products/does-not-exist`;
  - `/products/wall-mounted-supply-cabinet` in the Consumer channel;
  - Exam Room Step Stool while Brightline is suspended. Suspend with `POST /admin/marketplace/vendors/<brightline id>` and body `{ "status": "suspended" }`, using an admin session; the admin UI has no control for it. Then set `{ "status": "active" }` again and confirm the page is back.
- [x] 4.4 [storefront] Add `src/app/(shop)/products/[handle]/loading.tsx`, a skeleton of the tile, text and buy box, with styles in `globals.css`. Verify manually: throttle the network in browser dev tools and open a product, and the skeleton shows inside the shop header; the layout works at phone width
- [x] 4.5 [storefront] Verify manually:
  - signed out, selecting Medium and pressing Add to cart goes to `/login` with `returnTo=/products/vinyl-exam-gloves-box-of-100?variant=<Medium id>`, and after signing in Medium is selected and the cart is unchanged;
  - `?variant=variant_doesnotexist` selects Small and shows "That option isn't available. Showing Small instead.";
  - `?variant=<script>alert(1)</script>` shows the same notice and no part of the value;
  - "Non-Slip Exercise Mat" shows "Only 5 left" and allows a quantity above 5
- [x] 4.6 [docs] In README.md "Shopper experience", describe the product page (variants, stock labels, quantity limit, not-found, the link from catalog cards) and the variant label on cart and order lines. Verify the section renders correctly

## 5. Cart and order lines

- [x] 5.1 [storefront] In `src/app/(shop)/cart/page.tsx`, request `+items.variant_title` and show `variantLabel(variant_title)` after the product title on each `cart-line`. Verify manually:
  - with Small × 1 and Medium × 2 of Vinyl Exam Gloves in the cart, the lines read "· Small" ($9.90) and "· Medium" ($19.80);
  - a Nitrile Exam Gloves line shows no label;
  - `npm run typecheck` passes
- [x] 5.2 [storefront] In `src/app/(shop)/orders/[id]/page.tsx`, add `variant_title` to the item type and show `variantLabel(variant_title)` after the product title. Verify manually: after placing the order from 5.1, the confirmation page lists "Vinyl Exam Gloves, Box of 100 · Medium" in the Apex package, and `npm run typecheck` passes

## 6. Integration checks

- [x] 6.1 [storefront] Confirm `improve-storefront-error-handling` is implemented and archived: `storefront/src/app/error.tsx` and `storefront/src/app/(shop)/error.tsx` exist, and `openspec list --json` no longer lists that change. If not, apply it before continuing
- [x] 6.2 [e2e] In `e2e/demo.spec.ts`, add a step that:
  - opens Vinyl Exam Gloves from its card;
  - selects Size Medium and sets quantity 2;
  - adds it to the cart and sees a `cart-line` containing "Medium" totalling $19.80;
  - captures a `product-detail-page.png` screenshot.

  Verify `npm run demo` in `e2e/` passes with postgres, the backend and the storefront running
- [x] 6.3 [storefront] Run `npm run build` and `npm test`, and verify both succeed
- [x] 6.4 [storefront] Manual error checks with `npm run demo`:
  - (a) stop the backend, open a product page, and verify the **app-level** page "We can't reach the store right now" shows with no backend URL; start the backend, press "Try again", and verify the product page renders;
  - (b) with the backend running, open a product page and use React DevTools to toggle the `(shop)` error boundary (the method in Next's error.md), then verify the **shop-level** error state with "Try again" shows inside the shop header, with no price or Add to cart.

## Verification notes

How some checks were actually done (not tracked tasks):

- **1.4:** the admin UI check was replaced by a read-only database query showing the same facts. Each product exists once; Vinyl Exam Gloves has 3 variants and the step stool 2, each with one vendor offer at the right reference price; prices are 9.90 / 9.90 / 11.00 / 44.00 / 60.50; stock is 1,000,000 / 6 / 0; no backorders.
- **3.1, Consumer channel:**
  - Consumer lists Vinyl Exam Gloves and not the Business-only Exam Room Step Stool; Business lists both.
  - Checked through the storefront with each channel cookie.
  - The spec scenario now names these products instead of a count, because a dev database can hold other vendors' products.
- **5.2, order page evidence:** no test order with Medium was placed, so that the seeded Medium stock (6) stays intact. The evidence is:
  - the HTTP test (1.7), which places an order with Medium × 2 and asserts `variant_title` "Medium" in `GET /store/marketplace/orders/:id`;
  - the browser check, where an order of Nitrile Exam Gloves, Vinyl Exam Gloves Small and Exam Room Step Stool "Two steps" rendered "· Small" and "· Two steps" on the confirmation page, and the single-variant line unlabeled.

  The page renders every item with the same `variantLabel` code.
- **6.2:** the screenshot is `demo/screenshots/21-product-detail-page.png`, following the demo's numbered screenshots.
- **6.4 (b):** instead of toggling the boundary in React DevTools, a pass-through backend returned HTTP 500 for `GET /store/marketplace/offers` only.
  - Product page: "We couldn't load this page" inside the shop header and footer, with no price and no Add to cart.
  - Catalog: "We couldn't load the products", with no product cards.
  - After the pass-through recovered, "Try again" rendered the catalog.
- **Catalog scenario "Stock changed after the page loaded":** exercised in the browser. The check:
  - opened Vinyl Exam Gloves, selected Medium ("Only 6 left");
  - set Medium's stocked quantity to 0 with `POST /admin/inventory-items/:id/location-levels/:location_id`;
  - pressed Add to cart, which showed "Couldn't add to cart: Some variant does not have the required inventory", and the badge returned to its previous count;
  - confirmed no Medium line was added;
  - restored the stocked quantity to 6, with reserved still 0 and the page showing "Only 6 left" again.
- **Order of option values:** implementation found that Medusa returns option values alphabetically (Large, Medium, Small). The picker orders them by variant order (Small, Medium, Large); see design.md decision 2.

## Workflow follow-up

- Run `/opsx:verify add-product-detail-page` and resolve any CRITICAL issues.
- Archive with `/opsx:archive add-product-detail-page`, then run `openspec validate --specs --strict`. If `improve-storefront-error-handling` is archived first, as planned, check that both changes' Known Gaps edits to `catalog` survive.
- In `openspec/specs/catalog/spec.md`, remove the resolved Known Gaps: "No product detail pages" (keep collections, categories, search, pagination and images) and "One variant per product is assumed". Add the new Evidence entries: `src/lib/product.test.ts`, `group-by-vendor.unit.spec.ts` and the HTTP test.
- In `openspec/specs/buyer-orders/spec.md` and `openspec/specs/cart/spec.md`, add the HTTP test and the e2e step as Evidence for the variant-label requirements.
- In `openspec/specs/catalog/spec.md`, remove the Known Gaps line "The catalog load-failure scenarios ... have not been exercised with a failing offers request". Task 6.4 (b) exercised both scenarios on the catalog, and the product page too.
