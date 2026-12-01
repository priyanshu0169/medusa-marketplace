# Design: Build the customer storefront (Phase 2)

## Context

- **Phase 1 data:** INR prices, 71 categories, brands, attributes, moderation, vendor ownership, one stock pool and
  generated images. The development database holds the full NexaMart seed; the legacy USD products are retired.
- **Storefront today:** Next.js 16 with the App Router, plain CSS (`globals.css`), and server actions for cart,
  checkout and account. Every page is dynamic because it reads the channel and session cookies. Tests rely on its
  `data-testid` hooks.
- **D5:** Tailwind and shadcn, vendor portal later as its own app.
- **D11:** PostgreSQL search, validated by the spike in `docs/SEARCH_SPIKE.md`.

## Goals / Non-Goals

**Goals:** everything in the proposal, delivered module by module (§Implementation order), each tested before the next.

**Non-Goals:**
- Checkout and payment changes (Phase 3). COD, invoice and PayPal keep working unchanged.
- Coupons, password reset, notifications, content pages, newsletter.
- The vendor portal redesign (Phase 4) and the admin dashboard (Phase 6).

## Decisions

### 1. Search module (D11)
- **Module `search`:** a DML model `search_index_state` (last full rebuild, document count). A hand-written SQL migration
  enables `pg_trgm`, `unaccent` and `fuzzystrmatch`, and creates:
  - `product_search`: one row per product, with a weighted `tsvector`, GIN indexes on the document, title trigrams,
    category and channel arrays, and B-tree indexes on price, rating, sales and created_at;
  - `search_vocabulary` (word, frequency), trigram-indexed.
- **Indexer:** `src/modules/search/indexer.ts` runs one `INSERT … SELECT … ON CONFLICT` statement over Medusa's tables,
  for every product or a list of ids, and deletes the rows of products that are no longer visible.
  - Visible means published, not deleted, priced in the store's default currency, and owned by an active vendor (or no
    vendor, for legacy data).
  - Rating, review count and sales count come from `engagement.review` and completed order lines.
  - The vocabulary is rebuilt from titles, brands, category names, vendor names and attribute values.
  - SQL runs through the container's `PG_CONNECTION` (knex).
- **Query builder:** `src/modules/search/query.ts` holds the pure parts, unit-tested:
  - parameter parsing with zod;
  - correction of query words against vocabulary candidates;
  - SQL fragments for filters, sort and pagination;
  - facet definitions.
  Execution lives in `search/service.ts`. Facets run one grouped query each, applying every filter except their own.
- **Correction:** one SQL call returns, for each query word, either the word itself (if it's in the vocabulary) or the
  best candidate with similarity above 0.2 or edit distance ≤ 2 (words of 4 or more characters). The search runs with
  all corrected words first, then with any of them if that finds nothing (`mode: "and" | "or"`).
- **Freshness:**
  - Subscribers on `product.created/updated/deleted` and `product-variant.created/updated/deleted` reindex those
    products.
  - `order.placed` reindexes the ordered products (stock and sales).
  - Engagement calls reindex after review changes; vendor status changes (admin update and review) reindex the
    vendor's products.
  - A scheduled job rebuilds everything every 15 minutes.
  - `npm run search:reindex` for operators; the NexaMart seed rebuilds at the end; tests call the indexer directly.

### 2. Engagement module
- `review`: product_id, customer_id, vendor_id, rating (1–5), title, body, status (`published` / `hidden`),
  verified_purchase, author_name and metadata. There is a unique index on (product_id, customer_id) for rows that
  aren't deleted.
- `wishlist_item`: customer_id and product_id, unique together.
- **Store routes** (customer-authenticated where marked):
  - `GET /store/marketplace/products/:handle/reviews`
  - `POST`, `PATCH` and `DELETE /store/marketplace/products/:handle/reviews` (marked)
  - `GET`, `POST` and `DELETE /store/marketplace/wishlist` (marked)
- **Admin routes:** `GET /admin/marketplace/reviews` and `POST /admin/marketplace/reviews/:id` (hide or restore).
- **Verified purchase:** checked at creation by a query over the customer's orders and their line items' product ids.
- **Author name:** the customer's first name and last initial, saved with the review so later profile changes don't
  rewrite history.

### 3. Store APIs for discovery
- `GET /store/marketplace/home` returns sections from `product_search` for the request's channel:
  - featured categories (category metadata `is_featured`, with counts and a representative image);
  - best sellers (sales count, then rating);
  - new arrivals (created_at);
  - top rated (rating, with at least 3 reviews);
  - featured vendors (active vendors by rating and product count).
- `GET /store/marketplace/vendors/:code` returns the public profile: active vendors only, with no economics.
- The search and suggestions routes are as in the spec.
- Store routes require a publishable key, as in Phase 1; the sales channel comes from it.

### 4. Storefront architecture
- **Routes:**
  - `/` home; `/search`; `/c/[handle]`; `/vendors/[code]`; `/products/[handle]`; `/wishlist`; `/cart`;
  - `/account`, `/account/profile`, `/account/addresses`, `/account/business`; `/orders`, `/orders/[id]`;
  - `/login`, `/register`.
  - `/api/suggest` is a Route Handler that proxies suggestions with the channel's key, so the browser doesn't need
    CORS for the backend.
- **Data:** server components fetch through `src/lib/catalog.ts`. Public catalog reads (categories, home, search, vendor
  profile) use `fetch` with `next: { revalidate: 60, tags: [...] }`; customer data uses `no-store`. This follows
  `node_modules/next/dist/docs/01-app/02-guides/caching-without-cache-components.md`. Cache Components aren't enabled:
  every page is dynamic because of the session cookies, and migrating is out of scope.
- **Mutations:** server actions with `revalidatePath`, as in Phase 0 and 1 (`02-guides/forms.md`,
  `02-guides/server-actions.md`). Forms that show inline field errors use `useActionState`.
- **Client components** only where interactivity needs them: search box with suggestions, mobile drawer and filter
  sheet, gallery, wishlist heart, quantity steppers, review form, toaster.
- **Images:** `ProductImage` uses a sized `<img>` for SVGs (lazy, async decoding, eager and high fetch priority for the
  first image on a page) and `next/image` for raster images from configured remote patterns (vendor photos, Phase 4).
  This follows `01-getting-started/12-images.md`. Generated SVGs are 2–3 KB.
- **Gallery:** the image generator takes a `view` (front, detail, lifestyle) that changes the composition while keeping
  the colours from the key. The seed adds the two extra views to seeded products (repair step) through the same
  upload-once path.
- **Recently viewed:** a cookie `nx_recent` holding up to 12 handles, written by a tiny client effect on the product
  page; the server reads it to render the lists (search with `handles=`).
- **Channel separation:** every catalog request carries the active channel's publishable key, so a Business-only
  product never appears in Consumer pages, suggestions or home sections.

### 5. Design system
- **Tailwind CSS v4** through `@tailwindcss/postcss`, importing only `tailwindcss/theme` and `tailwindcss/utilities`
  (no preflight). Shop pages render inside a `.nx` root with its own base styles, so the vendor portal's existing CSS
  is unaffected.
- **Tokens:** brand teal, accent saffron, neutrals, radius, shadows, fonts (system stack with Inter-like metrics). They
  are CSS variables mapped into Tailwind's theme.
- **Primitives** in `src/components/ui`, built with `class-variance-authority` and `tailwind-merge` (shadcn style):
  Button, IconButton, Input, Textarea, Select, Checkbox, Badge, Card, Sheet (native `<dialog>`), Skeleton,
  RatingStars, Price, Pagination, Breadcrumbs, EmptyState, ErrorState, Section header.
- **Icons:** Lucide.
- **Breakpoints:** 360–639 mobile, 640–1023 tablet, 1024 and up desktop. The product grid has 2, 3 and 4–5 columns.

### 6. Cart and orders
- **Cart groups:** lines grouped by vendor using the existing offers mapping (variant to vendor name). Totals still come
  from Medusa, and the checkout step is unchanged.
- **Move to wishlist:** a server action that adds to the wishlist, then removes the line.
- **Tracking timeline:** built from the marketplace order view: suborder status and `updated_at` for the seller's
  decision. Shipped and Delivered are upcoming until Phase 3.

### 7. Account
- **Profile and addresses:** Medusa's Store customer APIs through the JS SDK with the session token.
- **Validation:** zod in server actions (Indian mobile `+91` plus 10 digits; 6-digit PIN; a state from the Indian
  state list).
- **Default address:** saved as `is_default_shipping`; checkout prefills from it.

## Cross-layer impact
- **New endpoints:** see the proposal. All exclude economics; review authors are shown as first name and last initial.
- **Old clients:** the e2e demo uses `/` as a product grid; it moves to `/search`. `/?vendor=` redirects.
- **Caching:** catalog pages may show data up to 60 seconds old. Actions that change catalog data (reviews, wishlist)
  revalidate the affected paths.
- **Loading, empty and error states:** the shop segment's `loading.tsx` and `error.tsx`, plus a Suspense skeleton per
  section.

## Data model changes
- **New tables:** `product_search`, `search_vocabulary` and `search_index_state` (search module); `review` and
  `wishlist_item` (engagement module). Migrations are additive.
- The search tables can be rebuilt at any time from Medusa's data.
- **Rollback:** unused tables remain; the extensions are harmless.

## Risks / Trade-offs

| Risk | Mitigation |
|---|---|
| The indexer SQL depends on Medusa table names | HTTP tests exercise it; it lives in one file; README note for upgrades |
| Read-model prices differ from Medusa pricing once price lists exist | Product pages and the cart use Medusa prices; revisit in Phase 5 |
| Reviews published without pre-moderation | Rate limit, length limits, sign-in, admin hide; flagged for approval |
| Subscribers miss an event (worker down) | 15-minute full rebuild |
| Tailwind next to legacy CSS | No preflight; shop pages under `.nx`; the vendor portal is checked visually |

## Implementation order
1. Search module: migrations, indexer, query builder (unit), service, routes, subscribers, job, reindex script, HTTP
   tests.
2. Engagement module: reviews and wishlist, admin moderation, HTTP tests; seed reviews; gallery views in the seed.
3. Home and vendor endpoints, HTTP tests.
4. Storefront foundation: Tailwind, tokens, primitives, layout (header, search box, menu, drawer, footer), catalog
   client library.
5. Homepage.
6. Listing, search and category pages with filters and the mobile sheet.
7. Product page: gallery, specifications, reviews, vendor card, related, recently viewed.
8. Vendor storefront.
9. Wishlist page and hearts.
10. Cart grouping and move to wishlist.
11. Account overview, profile, addresses; orders and tracking.
12. Admin review moderation; README; e2e storefront spec (desktop and mobile); demo spec update; full regression.

## Open Questions
- None blocking. The five decisions are listed in the proposal for approval.
