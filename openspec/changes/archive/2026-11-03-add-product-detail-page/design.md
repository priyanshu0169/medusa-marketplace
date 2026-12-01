# Design: Add a product detail page

## Context

See proposal.md for the motivation and scope. What shapes the approach:

- **No new backend endpoint is needed.** Checked against the running backend with the Business publishable key:
  - `GET /store/products?handle=<handle>` returns the product.
  - With `fields=*variants.calculated_price,+variants.inventory_quantity,*options,*options.values,*variants.options,*images` the response has per-variant prices, options and available stock.
  - An unknown handle returns an empty list. A Business-only product requested with the Consumer key returns 404 by id and is absent from the list by handle.
- **Vendor visibility is a marketplace rule that Medusa doesn't enforce.**
  - A product is sellable only when a variant has an active `vendor_offer` from a vendor with status `active`.
  - Today only `(shop)/page.tsx` applies this rule, by filtering `GET /store/marketplace/offers`. Medusa still returns a suspended vendor's published products.
- **Every product has one variant.**
  - Both the seed and the vendor CSV workflow create one variant, "Pack: Standard".
  - The catalog uses `variants[0]`; the seed links an offer to `variants[0]` only and keys inventory levels by SKU.
- **Stock enforcement differs by supplier type.**
  - Mock-vendor variants have `manage_inventory: true, allow_backorder: false`, so Medusa refuses an add that's larger than the available stock.
  - Vendor-portal variants (Cedar, CSV uploads) have `allow_backorder: true`, because the vendor confirms stock when accepting the suborder. The demo's "short stock" step depends on that.
- **The seed skips itself** when any vendor exists, so an existing database needs a separate idempotent script (the same pattern as `enable-paypal.ts`).
  - The HTTP test calls `seedMarketplace` and reads `seed.products[].variants[0]` and `seed.apiKeys` (`marketplace-checkout.spec.ts`, lines 24–33), so the seed's return shape must stay.
- **Line items and variant names.** Checked read-only against an open cart:
  - Medusa's cart line already carries `variant_title` (and `product_handle`); the Store API returns them with `fields=+items.variant_title`.
  - The Store API **ignores** nested fields such as `items.variant.product.variants`, so the cart can't learn how many variants a product has.
  - The buyer order view builds its items from the `vendor_suborder_item` snapshot, which has `product_title` and `line_item_id` but no variant title. Native order line items do have `variant_title`.
- **Testing tools.**
  - The storefront has no test runner; its quality gates are `npm run typecheck` and `npm run build`.
  - Node 24 (installed: 24.22) runs TypeScript test files directly with `node --test`, stripping types without a dependency.
  - `storefront/tsconfig.json` has `noEmit: true`, which permits `allowImportingTsExtensions`.
  - The admin UI has no control to suspend a vendor; `POST /admin/marketplace/vendors/:id` accepts `status: "suspended"`.
  - Nothing deactivates a single vendor offer.
- **Dependency**: `improve-storefront-error-handling` adds `src/app/(shop)/error.tsx` (page-level failures, inside the shop layout) and `src/app/error.tsx` (bootstrap failure, for example the backend being down). This change relies on both and doesn't add its own error boundary.

Next.js 16 docs read (in `storefront/node_modules/next/dist/docs/01-app/`):

| File | Takeaway |
|---|---|
| `03-api-reference/03-file-conventions/dynamic-routes.md` | `[handle]` folder; `params` is a Promise and must be awaited |
| `03-api-reference/03-file-conventions/page.md` | `searchParams` is a Promise as well |
| `03-api-reference/04-functions/not-found.md` | `notFound()` throws, so call it in the render path; Next injects `noindex` |
| `03-api-reference/03-file-conventions/not-found.md` | segment `not-found.tsx` renders for `notFound()`; once streaming has started the status stays 200 |
| `03-api-reference/03-file-conventions/loading.md` | `loading.tsx` wraps the segment's page in Suspense |
| `03-api-reference/04-functions/generate-metadata.md` | `generateMetadata` gets the same `params`; `fetch` is memoized, and React `cache` can be used when it isn't |
| `01-getting-started/04-linking-and-navigating.md` | "Native History API": `window.history.replaceState` integrates with the Next router and `useSearchParams` |

## Goals / Non-Goals

**Goals:**
- One shared definition of "sellable variant", used by both the catalog and the product page, so the suspended-vendor rule can't drift between them.
- Selecting a variant is instant: all variants' data is rendered once and selection happens on the client, with no extra server round trip.
- Reuse `AddToCart` and `addToCartAction` unchanged in behavior; the product page only decides which variant id and maximum quantity they get.
- The variant and stock rules are covered by automated tests, even though the storefront has no test framework.

**Non-Goals:**
- Changing any Store API response, or adding a marketplace endpoint. The order view gains one additive field (decision 8).
- A storefront test framework. `lib/product.ts` is tested with Node's built-in runner and no new dependency (decision 2); component and page tests remain a separate change.
- Real-time stock. Stock is read when the page renders; Medusa's refusal on add stays the final check.
- Restricting what the public Store API already exposes. The page only avoids repeating exact stock (decision 2).

## Decisions

### 1. Look the product up by handle with `sdk.store.product.list({ handle })`
- The page calls `list({ handle, region_id, limit: 1, fields })` and the offers endpoint in parallel (`Promise.all`), with the active channel's SDK from `getSdk()`.
- An empty list means not found; an exception means a backend failure.
- **Alternative:** `/products/<id>` with `retrieve(id)`. Rejected: ids are unreadable, and handles are already unique (the seed slugs titles; vendor products get a `-<vendorcode>` suffix).
- A wrong-channel handle and an unknown handle produce the same empty list, so the not-found page can't reveal what other channels sell. No special code is needed for that.

### 2. A pure, self-contained `lib/product.ts` builds the view model, and both pages use it
It's framework-free:
- type-only imports, no `@/` path aliases, no SDK or React values;
- so `node --test` can run it directly.

It exports these functions:

| Function | Purpose |
|---|---|
| `sellableVariants` | which variants can be sold |
| `variantAvailability` | stock label, buyable flag and quantity limit |
| `pickVariant` | initial selection and fallback notice |
| `representativeVariants` and `lowestPrice` | catalog cards |
| `variantLabel` | cart and order lines |
| `optionGroups` | option grouping |
| `variantOptionMap` | a variant's option values by option title |
| `matchVariant` | the variant for a selection |
| `isChoiceSelectable` | whether a choice can be picked |

It also exports the constants `LOW_STOCK_THRESHOLD`, `MAX_LINE_QUANTITY` and `DEFAULT_VARIANT_TITLE`.

**`sellableVariants(product, offerByVariant)`**: the variants that have an offer in the offers response (which already contains only active offers from active vendors) **and** a non-null `calculated_price.calculated_amount`.

**`variantAvailability(variant)`**, from `manage_inventory`, `allow_backorder` and `inventory_quantity`. It returns a label, whether the variant is buyable, and a max quantity:

| Variant | Label | Add to cart | Max quantity |
|---|---|---|---|
| stock not tracked | In stock | on | 99 |
| available > 10 | In stock | on | backorder ? 99 : min(available, 99) |
| available 1–10 | Only N left | on | backorder ? 99 : N |
| available ≤ 0, no backorder | Out of stock | **off** | — |
| available ≤ 0, backorder | Supplier confirms availability | on | 99 |

- Constants: `LOW_STOCK_THRESHOLD = 10` and `MAX_LINE_QUANTITY = 99`.
- The result never contains the raw count. For a no-backorder variant the limit equals the stock up to 99, so it never offers more than exists; above 99 only the cap of 99 reaches the browser (decided during implementation: the stock cap wins over hiding counts between 11 and 99).
- A tracked variant whose `inventory_quantity` is missing is treated as "In stock" (see Risks).

**`pickVariant(sellable, requestedId)`**: returns the selected variant and an optional fallback notice, following the spec "Variant in the URL" / "Default selection". The notice is built only from the chosen variant's title. The requested value is compared, never copied into output.

**`representativeVariants(sellable, vendorCode?)`**: what a catalog card shows. It returns all sellable variants, or only the filtered vendor's when a supplier filter is active. The card uses the first one's supplier and, with 2 or more, "From" the lowest price.

**`lowestPrice(variants)`**: the lowest price among the given sellable variants, for the card's "From" price.

**`variantLabel(title)`**: returns the title to show after a product title on cart and order lines, or nothing for `null` and for the default single variant "Standard" (decision 8).

**Option choices** (used by `ProductPurchase`, decision 3):
- **`optionGroups(product)`:** one group per product option.
  - Values are ordered by the intended variant order, the order the variants were created and are returned in (Small, Medium, Large).
  - Medusa returns `product.options[].values` alphabetically (Large, Medium, Small), so that order isn't used.
  - Values no variant uses come last.
  - Found during implementation; a test covers the alphabetical case.
- **`variantOptionMap(variant, product)`:** a variant's option values keyed by option title. It reads `option.title`, or resolves `option_id` through the product's options.
- **`matchVariant(variants, selection)`:** the variant whose option values all match the selection.
- **`isChoiceSelectable(variants, selection, title, value)`:** true when some sellable variant has that value together with the other current choices. Choices without one are disabled.

Tests:
- `src/lib/product.test.ts` imports `./product.ts`, so `tsconfig.json` gets `allowImportingTsExtensions: true`; `noEmit` is already set.
- `npm test` runs `node --test src/lib/*.test.ts`.
- The tests cover:
  - default selection;
  - an unknown, foreign or unsellable `?variant=`, including a value with markup that must not appear in the notice;
  - a product where only a later variant is sellable;
  - an offer-less variant and a price-less variant;
  - every availability row and the 99 cap;
  - the supplier-filtered representative and the lowest price;
  - `variantLabel`;
  - option grouping (including Medusa's alphabetical value order), variant matching and choice selection with one and two options.
- These are the scenarios that seed data and manual checks can't reach.

The **catalog page** uses `sellableVariants` and `representativeVariants` instead of checking `variants[0]`. A product is listed if at least one variant is sellable, and the supplier filter matches when any sellable variant belongs to the chosen vendor.

**Alternatives:**
- Keep the logic inline in each page. Rejected, because the vendor rule then exists in two places.
- Add Vitest or Jest. Rejected for this change: a new dependency and config for one pure module.

### 3. Server renders everything; one client component handles selection
- `products/[handle]/page.tsx` (Server Component):
  - awaits `params` and `searchParams` and loads the data;
  - calls `notFound()` when the product is missing or has no sellable variants;
  - builds a serializable list of variants: id, title, option values, price, supplier name, and the availability from decision 2 (label, buyable and capped max, never the raw `inventory_quantity`);
  - picks the initial variant.
- It passes that list to `ProductPurchase` (Client Component). That component holds the selected variant id and renders:
  - the option groups;
  - the price, "Sold by" and the availability label;
  - `AddToCart`.
- Option groups: a value is enabled when some sellable variant matches it combined with the other current selections. A selection maps to the variant whose option values all match.
- No token, cart id, reference price or raw stock count is passed to the client. The offers response doesn't contain reference prices anyway (catalog spec "No internal pricing data"). Offers are filtered on the server to the product's own variants.
- The fallback notice is plain React text built from Medusa's variant title. The `variant` search parameter is never rendered. `ProductPurchase` hides the notice after the shopper's first selection change.
- Prices are formatted on the server (`priceLabel`), because `money()` lives in `lib/medusa.ts`, which uses server-only cookies.
- A shared `components/product-tile.tsx` draws the product picture or the initials tile, on both the catalog cards and the product page.
- **Alternative:** render the selection on the server from `?variant=`, using `<Link>` or `router.replace`. Rejected: every click would re-fetch the product and offers from the backend (about 0.3 s per request) for data the page already has.

### 4. Keep the URL in sync with `window.history.replaceState`
- On selection, the client calls `window.history.replaceState(null, "", "?variant=<id>")`.
- This doesn't trigger a server render, and Back skips intermediate selections, as the spec requires.
- The server reads `searchParams.variant` only for the first render and the fallback notice.
- `UrlToasts` removes only `notice` and keeps `variant`, so the sign-in return toast doesn't lose the selection (checked in `components/url-toasts.tsx`).
- **Alternative:** `pushState`. Rejected: Back would step through every size tried.

### 5. Extend `AddToCart` with optional props; existing callers are unchanged
- New optional props:
  - `maxQuantity`: clamps the stepper and the typed value;
  - `disabled` with `disabledLabel` (for example "Out of stock").
- `ProductPurchase` passes `returnTo="/products/<handle>?variant=<id>"`, so the sign-in redirect comes back to the same variant.
  - `safeReturnTo` already accepts same-site paths, and AddToCart URL-encodes the value.
  - `withNotice` appends `&notice=` when the path has a query.
- The component gets `key={variantId}`, so switching variant resets the quantity to 1.
- The catalog's single-variant cards pass none of the new props and behave as today.
- **Alternative:** a separate PDP-only add-to-cart component. Rejected: it would duplicate the optimistic badge, toast and rollback logic that the `cart` spec describes.

### 6. Not found and metadata
- `products/[handle]/not-found.tsx` shows "We couldn't find that product" with a link to `/`.
- The loader is wrapped in React `cache()` (`loadProductPage(handle)`). That way `generateMetadata` (title "<product> · <tenant name>") and the page share one request. The JS SDK's fetch options vary, so relying on `fetch` memoization alone isn't safe.
- `generateMetadata` returns a generic title for a missing product. The page itself calls `notFound()`.
- Because `loading.tsx` streams, the not-found HTTP status can stay 200. The same trade-off is accepted in `improve-storefront-error-handling`; Next adds `noindex`.

### 7. Seed: multi-variant demo products, a shared builder and a per-variant repair script

**Data shape**
- `DemoProduct` gains an optional `option` (`{ title, values }`) and `variants` (`{ value, vendor_sku, reference_price, stock? }`).
- Products without `variants` keep "Pack: Standard", so existing products, SKUs, prices and the e2e totals don't change.

**Shared builder: new `backend/src/scripts/demo-catalog.ts`**
- It's a separate module, not part of `seed-marketplace.ts`, because both the seed and the one-off script import it; this avoids a circular import.
- It exports the `DemoProduct`, `DemoVariant`, `DemoCatalogContext` and `DemoCatalogReport` types, `DEFAULT_DEMO_STOCK`, and the helpers `demoHandle`, `demoSku` and `demoVariants`.
- **`createDemoCatalogProducts(container, products, ctx)`:**
  - creates the products with **all** their variants through `createProductsWorkflow`, no more `variants[0]`;
  - then calls `ensureDemoOffersAndStock`;
  - returns the created products.
- **`ensureDemoOffersAndStock(container, products, ctx)`:**
  - per variant by SKU, creates a missing vendor offer and its link, and a missing stock level at `ctx.stockLocationId`, so it only adds stock levels for its own items;
  - returns `{ offersCreated, stockLevelsCreated, missingVariants }`.
- `ctx` is `{ vendorByCode, shippingProfileId, businessChannelId, consumerChannelId, stockLocationId }`.
- `seedMarketplace` replaced its inline product, offer, link and inventory code with one `createDemoCatalogProducts` call. It still returns `{ region, businessChannel, consumerChannel, apiKeys, vendors, products, northwind }` unchanged.

**New `scripts/seed-variant-products.ts`** (run with `npx medusa exec`). It exports `addVariantDemoProducts(container)`, which returns `{ created, offersRepaired, stockLevelsRepaired, missingVariants }` and which the HTTP test calls directly. The default export logs that result. It targets only the multi-variant demo products, so it never recreates or changes other demo data.
- Finds the Business and Consumer sales channels (`metadata.marketplace_channel`), the default shipping profile, the store's default stock location and the vendors by code. It stops with a clear message if a required vendor or channel is missing.
- For a demo product whose handle doesn't exist, it creates the product through `createDemoCatalogProducts`.
- For a demo product that exists, `ensureDemoOffersAndStock` checks each variant by SKU and creates whatever is missing:
  - the vendor offer and its link, found through the variant's `vendor_offer` link;
  - the inventory level at the stock location.
  - A variant missing from an existing product is reported, not created. That would mean someone edited the product by hand.
- It logs each product and repair, or "nothing to add".
- This makes a rerun repair an interrupted run (spec "Interrupted run"). Idempotency by handle alone would leave an offer-less product hidden forever.

**New SKUs**
- Vinyl Exam Gloves: `APX-VGL-S`, `APX-VGL-M`, `APX-VGL-L`, at reference $9 / $9 / $10, so buyer prices are $9.90 / $9.90 / $11.00. Stock is default / 6 / 0.
- Exam Room Step Stool: `BRT-STP-1`, `BRT-STP-2`, at reference $40 / $55, so buyer prices are $44.00 / $60.50. Stock is default.
- Buyer prices come from `buyerPriceFromReference`. Mock vendors keep `allow_backorder: false`.

**Alternatives:**
- Turn an existing product such as Nitrile Exam Gloves into a multi-variant product. Rejected: the e2e flow and README totals ($139.70, $26.40) depend on its single $13.20 variant.
- Wrap the script in a workflow with compensation. Rejected: the per-variant repair already recovers from any partial state, and a demo script doesn't need rollback.

### 8. Variant names on cart and order lines
- **Cart page:** request `+items.variant_title` with the cart, and render `product_title` plus ` · ` plus `variantLabel(variant_title)`.
- **Order view** (`api/utils/marketplace-order-view.ts`):
  - add `items.id` and `items.variant_title` to the native order fields;
  - map each suborder item's `line_item_id` to that title;
  - add `variant_title` (or `null` when not found) to each item.
- **Order page:** renders it with the same `variantLabel` rule. The admin view shares the builder, gets the field too, and ignores it.
- **Alternatives:**
  - Decide by the product's variant count. Rejected: the Store API ignores `items.variant.product.variants` (verified), so the cart can't know it.
  - Snapshot the title on `vendor_suborder_item`. Rejected: it needs a migration, and orders placed before it would have no title.
  - Always show the title. Rejected: every existing line would say "Standard".

## Cross-layer impact

| Layer | Change | Shape / compatibility |
|---|---|---|
| Store API (built-in) | none | The product page requests extra fields: `+variants.inventory_quantity,*options,*options.values,*variants.options,*images`. The cart page adds `+items.variant_title` |
| `GET /store/marketplace/offers` | none | Used as is; the page keeps the entries whose `variant_id` belongs to the product |
| `GET /store/marketplace/orders/:id` | additive `items[].variant_title: string \| null` per suborder item | Not breaking. Callers: storefront order page (uses it), admin marketplace order view (shared builder, ignores it), HTTP test. Ownership and 404 behavior unchanged |
| Seed / scripts | builder extracted, 2 products added, new repair-capable script | Existing seeded rows unchanged; the new rows are additive; the `seedMarketplace` return shape is unchanged |
| Catalog page `/` | `sellableVariants`, `representativeVariants`, links, "From"/"Choose options" | Existing `data-testid` hooks (`product-card`, the Add to cart button on single-variant cards) are kept |
| Product page `/products/[handle]` | new | Data: product (title, description, handle, images, options, variants with price, options, stock flags), offers. Client receives availability labels and capped maxima only |
| Cart page `/cart`, order page `/orders/[id]` | variant label after the product title | `cart-line` and `suborder` hooks kept; single-variant lines render as today |
| `AddToCart` | optional `maxQuantity`, `disabled`, `disabledLabel` | Backward compatible; catalog call sites unchanged |
| Server actions | none | `addToCartAction(variantId, quantity)` already accepts any variant |
| Storefront tooling | `npm test` script, `allowImportingTsExtensions` | No new dependency |

**States on the product page:**

| State | Behavior |
|---|---|
| Loading | `products/[handle]/loading.tsx`: a skeleton of the tile, text and buy box inside the shop layout |
| Empty | Not applicable: a product with no sellable variant is "not found" |
| Not found | `not-found.tsx` |
| Error (product or offers request) | Thrown, and caught by `(shop)/error.tsx` from the dependency; shown inside the shop layout |
| Error (backend down) | The shop layout's bootstrap fails first, so the app-level `src/app/error.tsx` from the dependency shows "We can't reach the store right now" |
| Add failure | The existing toast and rollback in `AddToCart` |

**Caching:**
- The page is dynamic: it reads cookies through `getContext()` and `searchParams`, and its fetches go through the SDK without caching, like the catalog.
- No `revalidatePath` is needed. Adding to cart already updates the badge from the action's result.

**Cart and checkout items (design rule):**

| Item | How this change affects it |
|---|---|
| State ownership | Unchanged: the Medusa cart, its id in the `mp_cart_<channel>` cookie, and the selected variant and quantity as client state only |
| Channel, region and currency | From `getContext()`; the price comes from the region's `calculated_price` |
| Authentication | Unchanged: signed-out shoppers are redirected by the existing action result |
| Shipping, payment, order creation | Not affected. The order view only reads one more native field |
| Partial failure | A stock refusal returns an error value, shown as a toast with the badge rolled back |
| Double submission | The button is disabled while pending, as today |
| Routing | Variants of one product from one vendor group into one suborder through the existing `groupLinesByVendor`; a unit test is added as evidence |

## Risks / Trade-offs

- [Stock shown on the page is stale by the time of add] → The label is informational. Medusa refuses over-stock adds for no-backorder variants, and the shopper sees the refusal as a toast (spec scenario "Stock changed after the page loaded").
- [`inventory_quantity` is only returned when the channel has a stock location] → Both seeded channels are linked to "Vendor Direct". If it's missing, `variantAvailability` treats a tracked variant with an unknown quantity as "In stock" with max 99, and Medusa still enforces the stock.
- [The public Store API still returns exact stock to anyone who asks for `+variants.inventory_quantity`] → Pre-existing Medusa behavior, out of scope. The page itself doesn't repeat it.
- [The offers endpoint returns every offer, including other channels' variant ids] → Pre-existing; the page filters on the server and sends only its own variants. A `variant_id` filter is a listed follow-up.
- [The "Standard" convention] → A real variant titled "Standard" next to other variants would be unlabeled on cart and order lines. Acceptable: only the seed and the vendor CSV create variants, and both use "Standard" only for single-variant products.
- [Suspended-vendor check needs the admin API] → Task 4.3 suspends through `POST /admin/marketplace/vendors/:id` and restores `active` afterwards, because the admin UI has no control for it.
- [`node --test` relies on Node's type stripping] → Works on the project's Node 24. `lib/product.ts` must stay free of non-erasable TypeScript syntax (no `enum`, no parameter properties) and of path aliases.
- [Not-found responses may return HTTP 200] → An accepted Next.js streaming trade-off; `noindex` is injected.
- [The e2e uses card text to find products] → The new product titles don't contain "Nitrile Exam Gloves". Card counts in e2e are `>=` checks (9 Business, 4 Consumer), which still pass with 11 and 5. Your current dev database has more products from test vendors, so manual checks look for the new products rather than exact counts.

## Migration Plan

1. Groups 1–5 can start before `improve-storefront-error-handling` is done. It must be archived before group 6 (integration checks).
2. Fresh database: `npm run seed` creates all products, including the new ones.
3. Existing database: in `backend/`, run `npx medusa exec ./src/scripts/seed-variant-products.ts`. It's safe to rerun and repairs a partial run.
4. Rebuild the storefront (`npm run demo`).
5. Rollback:
   - Revert the code. The `variant_title` field disappears from the order view; no caller depends on it outside this change.
   - The two seeded products can stay, because they're ordinary published products. If they should go, delete them in the admin under Products, then remove their vendor offers with a database reset. The PoC has no offer-delete UI.
