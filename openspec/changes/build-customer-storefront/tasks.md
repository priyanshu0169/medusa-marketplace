# Tasks: Build the customer storefront (Phase 2)

Acceptance:
- Every scenario in `specs/*/spec.md` of this change is covered by a unit test, an HTTP test, a Playwright test or a
  listed manual check.
- `backend npm run typecheck`, `npm run test:unit` and `npm run test:integration:http` pass.
- `storefront npm run typecheck`, `npm test` and `npm run build` pass.
- The e2e storefront spec passes at desktop and mobile sizes, and the demo spec passes.
- COD checkout, the vendor portal and the admin keep working.

## 1. Search module

- [ ] 1.1 [backend] Module `search`: state model, SQL migration (extensions, `product_search`, `search_vocabulary`, indexes).
- [ ] 1.2 [backend] Indexer: rebuild all or some products; visibility rules; vocabulary rebuild.
- [ ] 1.3 [backend] Query builder (params, correction, filters, sort, facets), with unit tests.
- [ ] 1.4 [backend] Store routes: search and suggestions.
- [ ] 1.5 [backend] Subscribers, scheduled job, `npm run search:reindex`, seed rebuild.
- [ ] 1.6 [e2e] HTTP spec: read model visibility, channel separation, params, typo correction, fallback, facets, sort and pagination, suggestions, freshness.

## 2. Engagement module

- [ ] 2.1 [backend] Module `engagement`: review and wishlist_item models, migrations.
- [ ] 2.2 [backend] Review routes (list with summary, create, edit, delete), verified purchase, reindex on change.
- [ ] 2.3 [backend] Wishlist routes; admin review moderation routes.
- [ ] 2.4 [backend] Seed: reviews (deterministic, idempotent) and gallery views for seeded products (repair).
- [ ] 2.5 [e2e] HTTP specs: reviews (scenarios in `reviews`), wishlist, moderation, seed rerun.

## 3. Discovery endpoints

- [ ] 3.1 [backend] Home and vendor profile routes.
- [ ] 3.2 [e2e] HTTP spec: home sections per channel, vendor profile, 404 for inactive vendors.

## 4. Storefront foundation

- [ ] 4.1 [storefront] Tailwind v4 (no preflight), tokens, `.nx` base, primitives in `components/ui`.
- [ ] 4.2 [storefront] Catalog library (search, suggestions, home, vendors, reviews, wishlist) with caching; `/api/suggest`.
- [ ] 4.3 [storefront] Layout: header, search with suggestions, category menu, mobile drawer, footer, toasts; unit tests for URL and cookie helpers.

## 5. Pages

- [ ] 5.1 [storefront] Homepage; `/?vendor=` redirect.
- [ ] 5.2 [storefront] `/search` and `/c/[handle]`: filters, sort, pagination in the URL, mobile filter sheet, states.
- [ ] 5.3 [storefront] Product page: gallery, specifications, reviews (summary, list, form), vendor card, related, recently viewed, wishlist heart.
- [ ] 5.4 [storefront] Vendor storefront `/vendors/[code]`.
- [ ] 5.5 [storefront] Wishlist page and hearts on cards.
- [ ] 5.6 [storefront] Cart grouped by seller, move to wishlist.
- [ ] 5.7 [storefront] Account overview, profile, addresses; business page restyled; orders and tracking timeline.
- [ ] 5.8 [storefront] Login and register restyled.

## 6. Admin, docs and verification

- [ ] 6.1 [admin] Reviews section on the Approvals page.
- [ ] 6.2 [docs] README: shopper features, search and reindexing, breaking changes.
- [ ] 6.3 [e2e] Playwright storefront spec on an isolated NexaMart stack: home, search with a typo, filters, category menu, product page (gallery, review), wishlist, cart groups, account address, order tracking; desktop, tablet and mobile.
- [ ] 6.4 [e2e] Demo spec updated for `/search`; passes.
- [ ] 6.5 Full regression: backend typecheck, unit and HTTP; storefront typecheck, tests and build; vendor portal and admin checked in a browser.

## 7. Portfolio polish (December 2026 brief)

- [x] 7.1 [storefront] Honest hero copy (no "thousands of products"); featured categories in one row on wide screens and a swipeable row on phones; featured sellers two per row on phones.
- [x] 7.2 [storefront] Featured brands on the homepage from the search brand facet (real counts, links to `/search?brand=`).
- [x] 7.3 [storefront] Search box: highlighted matches in suggestions; recent searches in localStorage with clear; unit tests for `pushRecentSearch` and `highlightParts`.
- [x] 7.4 [storefront] Product page "Buy now" (adds through `addToCartAction`, opens `/cart#checkout`).
- [x] 7.5 [verify] Storefront typecheck, unit tests and production build; browser check of Buy now, suggestions and recent searches at 1360 px; homepage at 390 px.
- [x] 7.6 Seeded demo reviews kept (user decision, 2 Dec 2026) and disclosed: `demo` flag and `demo_count` in the reviews API, "Demo review" tags, summary note, banner and footer copy.
- [x] 7.7 [storefront, backend] Catalog photography: curated `catalog-photos/sources.json` (263 photos, Pexels and Wikimedia Commons), `scripts/catalog-photos.mjs` (square WebP 480/1000, credits and seed map), seed step `seedPhotos` (idempotent, `NEXAMART_MEDIA_BASE_URL`), responsive `imageSources`, gallery captions and zoom, `/credits`, one-week cache headers for `/catalog/`.
- [x] 7.8 [backend] Home: featured category tiles use distinct images.
- [x] 7.9 [storefront] Next.js 16.4.3 → 16.4.6 (clears the moderate advisories).
- [ ] 7.10 Seed data quality: some generated attributes contradict the model name (e.g. a Kanjivaram silk saree with Material "Georgette"); align attribute generation with models.
