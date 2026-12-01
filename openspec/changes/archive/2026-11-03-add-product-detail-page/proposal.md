# Proposal: Add a product detail page

## Why

Shoppers can only see a product as a small card on the catalog page: there is no page for one product, no way to choose between variants, and no stock information before adding to cart. The `catalog` spec lists both gaps ("No product detail pages", "One variant per product is assumed"). Every seeded product also has exactly one variant, so a variant choice could not be demonstrated even if the UI supported it.

## What Changes

- **Product detail page** at `/products/<handle>` in the shop. It shows the product title, description, the image (or the existing coloured initials tile when the product has none), the selected variant's price and its supplier ("Sold by"), and Add to cart with a quantity stepper.
- **Variant selection**: one button group per product option (for example Size: Small / Medium / Large). The price, supplier and stock update without a page reload, and the URL records the choice as `?variant=<id>` so it can be shared or refreshed.
  - An unknown or unavailable `?variant=` falls back to the default variant, with a short notice that never repeats the requested value.
  - A variant is sellable only when its supplier has an active offer and the variant has a price for the region. Other variants are shown as unavailable and can't be selected.
- **Stock display** on the product page:
  - "In stock", "Only N left" (10 or fewer) or "Out of stock".
  - When Medusa enforces stock, Out of stock disables Add to cart and the quantity can't exceed the stock.
  - Suppliers that confirm stock themselves (vendor-portal suppliers, which allow backorders) are never blocked; at 0 or below they show "Supplier confirms availability".
  - The quantity is capped at 99 per add (and at the stock where Medusa enforces it), and the page doesn't send exact stock counts above 99 to the browser.
- **Cart and order pages name the variant**, for example "Vinyl Exam Gloves, Box of 100 · Medium", so two sizes of one product are distinguishable. The default single variant "Standard" stays unlabeled.
- **Not found**: an unknown handle, a product that isn't in the active channel, and a product with no sellable variant all show the same "We couldn't find that product" page with a link back to the catalog.
- **Loading and errors**: the page has its own loading skeleton. A failed backend request shows the shop-level error page added by `improve-storefront-error-handling`, which this change depends on.
- **Catalog listing changes**:
  - Every card links to its product page.
  - A product is listed when *any* of its variants is sellable, no longer only the first.
  - Cards for products with more than one sellable variant show "From $X" and a "Choose options" button that opens the product page, instead of adding an arbitrary variant to the cart.
  - With a supplier filter on, the card's price and supplier come from that supplier's variants.
  - Single-variant cards keep today's Add to cart.
- **Demo data**: two seeded products get real variants from the mock vendors.
  - "Vinyl Exam Gloves, Box of 100" (Apex; Small / Medium / Large; $9.90 / $9.90 / $11.00; Medium has 6 in stock, Large 0; Business and Consumer).
  - "Exam Room Step Stool" (Brightline; One step / Two steps; $44.00 / $60.50; Business only).
  - Each variant has its own vendor offer, price and stock.
  - A one-off script adds them to an existing database, because the seed skips itself once vendors exist. Rerunning it completes anything an interrupted run left out.
- No **BREAKING** changes. No endpoint is added. `GET /store/marketplace/orders/:id` gains an additive `items[].variant_title` field (string or null). Its callers keep working:
  - the storefront order page, which starts using the field;
  - the admin marketplace order view, which shares the same view builder and ignores the field;
  - `backend/integration-tests/http/marketplace-checkout.spec.ts`.

### Decisions and assumptions

| Topic | Decision | Source |
|---|---|---|
| Variants in data | Seed a few multi-variant products; vendor CSV upload stays one variant per product | user |
| Images | Placeholder tile; Medusa images are shown if a product has any | user |
| Error handling | Build on `improve-storefront-error-handling`. It must be archived before the integration checks (group 6); earlier groups don't need it | user; gate narrowed after review |
| Stock display | In stock / Only N left / Out of stock, with a quantity cap where Medusa enforces stock | user |
| Variant names on cart and order lines | Shown after the product title, except the default single variant "Standard" | review |
| Testing the variant rules | Pure rules tested with Node's built-in test runner; no storefront test framework | review |
| URL | `/products/<handle>` (handles are already unique) | default |
| Signed-out shoppers | Can view the page; Add to cart sends them to sign in and back to the same page and variant | default (same as the catalog) |
| Channel switch | Unchanged: switching channel already returns to the catalog | existing behavior |
| Supplier per variant | Offers belong to variants, so "Sold by" follows the selected variant. The seed keeps one supplier per product | default |
| Spec home | Requirements are added to the existing `catalog` capability | default |

## Capabilities

### New Capabilities
- None.

### Modified Capabilities
- `catalog`:
  - The listing requirement changes: a product is listed when any variant is sellable (an offer and a price), cards link to the product page, and multi-variant cards show "From $X" / "Choose options".
  - The Consumer-channel scenario names specific products (Vinyl Exam Gloves visible, the Business-only step stool not) instead of a catalog count that only holds on a fresh database.
  - New requirements for the product detail page, variant selection, stock display, quantity limits, not-found, loading and error states, and the seeded multi-variant products.
- `cart`: new requirement that cart lines name their variant.
- `buyer-orders`: new requirement that the order view returns each item's variant title and the order page shows it.

## Impact

- **Actors**: anonymous shoppers (view only) and customers (view and add to cart) in both the **business** and **consumer** sales channels. Vendors and admins are not affected.
- **Backend**:
  - Module, model, migration: not affected.
  - Workflows: not affected. The existing vendor grouping already routes each variant through its own offer.
  - API routes: `GET /store/marketplace/orders/:id` is touched (additive `items[].variant_title`, read from the native order line items). The page uses Medusa's built-in `GET /store/products` (by handle) and the existing `GET /store/marketplace/offers`, both unchanged.
  - Links: not affected. The existing variant ↔ vendor offer link is reused.
- **Seed/scripts**:
  - `backend/src/scripts/seed-marketplace.ts` supports several variants per demo product and adds the two products above.
  - New idempotent script `backend/src/scripts/seed-variant-products.ts` for existing databases. It works per variant, so a rerun repairs a partial run.
- **Tests**:
  - A unit test that two variants of one product from one vendor become one suborder with two lines ($16.20 payout + $3.60 fee = $19.80).
  - HTTP-test assertions:
    - each seeded variant has its own active offer and price;
    - the script repairs a removed offer link;
    - the order view returns `variant_title`.
  - Storefront: `src/lib/product.test.ts`, run with Node's built-in test runner (`npm test`), covering the variant and stock rules.
- **Storefront**:
  - New page, loading skeleton and not-found page under `src/app/(shop)/products/[handle]/`.
  - A variant picker component.
  - `AddToCart` gains an optional maximum quantity and disabled state.
  - The catalog page links cards and handles multi-variant products.
  - The cart page and the order page show the variant title.
  - Styles go in `globals.css`. `package.json` gains a `test` script.
  - No server action changes: `addToCartAction` already takes any variant id.
- **Admin extension**: not affected.
- **Vendor portal**: not affected. The new variants belong to mock vendors, not to the portal vendor.
- **README**: "Shopper experience" describes the product page. Setup notes say how to add the new demo products to an existing database.
- **e2e**: `e2e/demo.spec.ts` gains a product-page step: select Size Medium, add 2, and see a cart line labeled "Medium". Its existing card-based steps keep working.
- **Touches checkout, payment, vendor routing, inventory or authentication**:
  - Checkout, payment, vendor routing and authentication: **no**.
  - Inventory is **read** for the stock display (no inventory writes) and new inventory levels are seeded.

## Dependencies

- `improve-storefront-error-handling` must be implemented and archived before the integration checks (group 6 in tasks.md). It provides:
  - the shop-level `error.tsx` that this page relies on when the product or offers request fails;
  - the app-level `error.tsx` shown when the backend is down.

  Groups 1–5 don't depend on it.

## Out of Scope

- Variants in the vendor CSV upload and in the vendor portal product list.
- Image upload, image galleries for seeded products, and an image column in the vendor CSV.
- Several suppliers offering the same variant, or price comparison between suppliers.
- Search, categories, collections, pagination, related products, reviews and SEO work beyond the page title.
- Guest checkout. Buying still needs an account.
- A dedicated offer-lookup endpoint for one product. The page filters the existing offers response, as the catalog does today; a filter parameter is a follow-up if the catalog grows.
- Variant names in the vendor portal (it already shows the vendor SKU) and in the admin UI.
- Linking cart lines back to the product page.
- Limiting what the public Store API and offers endpoint already expose (exact stock when requested, variant ids of other channels). That's a pre-existing behavior; this change only avoids repeating it in the page.
