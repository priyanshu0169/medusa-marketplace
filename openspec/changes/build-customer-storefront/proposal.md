# Proposal: Build the customer storefront (Phase 2)

> Status: **proposed**. Phase 2 part 1 of the planned `rebuild-customer-storefront`. The checkout UI (part 2) stays in Phase 3.
> Search follows D11 after its spike (`docs/SEARCH_SPIKE.md`: PostgreSQL adopted). Design system per D5.

## Why

Phase 1 gave NexaMart an India catalog: categories, brands, attributes, moderation, generated images and INR prices.
The storefront still looks like the PoC: one product grid on the home page, no navigation, search, filters, gallery,
reviews, wishlist or account pages. A shopper can't find a product by typing, browse a category, compare sellers or
manage an address. Phase 2 builds a premium-quality customer storefront on the real Medusa APIs and catalog data,
keeping the Consumer and Business channels apart.

## What Changes

- **Design system (D5):**
  - Tailwind CSS v4 utilities with NexaMart tokens and Lucide icons.
  - Small, reusable UI primitives in `storefront/src/components/ui` (Button, Input, Select, Badge, Card, Sheet,
    Skeleton, Rating, Price, Pagination, Breadcrumbs, empty and error states) in the shadcn style.
  - Responsive layouts for mobile, tablet and desktop.
  - Tailwind's global reset is not used, so the vendor portal pages keep their current look.
- **Layout:**
  - Header with search and typeahead suggestions, a category menu, the channel switch, account, wishlist and cart.
  - A mobile drawer menu, and a footer that links only to real pages.
- **Search (D11, PostgreSQL):**
  - A `search` module with a `product_search` read model (full-text, trigram and edit-distance typo correction,
    facets, sorting) and a catalog vocabulary.
  - Kept fresh by event subscribers, a scheduled rebuild and `npm run search:reindex`.
  - Store routes: `GET /store/marketplace/search` (query, filters, facets, sort, pagination, per channel) and
    `GET /store/marketplace/search/suggestions`.
- **Homepage** from `GET /store/marketplace/home`: hero, featured categories, best sellers, new arrivals, top rated,
  featured vendors and recently viewed. All of it comes from catalog data; nothing is hardcoded.
- **Listing pages:**
  - `/search` and `/c/<category>` with filters (category, brand, vendor, price, rating, availability and the
    category's filterable attributes), sorting and pagination, all kept in the URL.
  - Mobile filter sheet; loading, empty and error states.
- **Product page:**
  - Image gallery: generated products get a deterministic gallery of three views.
  - Specifications, variants, stock, a vendor card, reviews (summary, list, write), related products, recently
    viewed and a wishlist toggle.
- **Vendor storefronts:** `/vendors/<code>` with profile, rating and products (searchable and filterable), backed by
  `GET /store/marketplace/vendors/:code`.
- **Reviews and ratings:**
  - An `engagement` module. Signed-in customers rate (1–5) and review a product once (edit and delete their own);
    reviews from customers who bought the product are marked "Verified purchase".
  - Product rating summaries, and a vendor rating averaged over the vendor's products.
  - Admins can hide or restore reviews (Approvals page).
  - The seed adds demo reviews.
- **Wishlist:** signed-in customers save products (`/store/marketplace/wishlist`, page `/wishlist`, heart toggles on
  cards and product pages); "Move to wishlist" from the cart.
- **Recently viewed:** the last 12 products viewed in this browser, on the product page, the home page and the account
  overview.
- **Multi-vendor cart:** lines grouped by seller, with quantity, remove and move-to-wishlist. Checkout stays as it is.
- **Customer account:**
  - `/account` overview; profile (name, phone, company); address book (add, edit, delete, default) on Medusa's
    customer APIs.
  - Business account (Phase 1 page, restyled).
  - Order history and order tracking: a status timeline built from the order and its seller packages.

**BREAKING:**

| Change | Callers |
|---|---|
| `/` becomes the homepage. The full product grid moves to `/search`; `/?vendor=<code>` moves to `/vendors/<code>` and `/search?vendor=<code>` (the old link redirects) | e2e demo, catalog spec scenarios |
| Product cards come from the search read model instead of the Store API plus the offers endpoint | Storefront only |

## Capabilities

### New Capabilities
- `product-search`: read model, search and suggestions APIs, typo tolerance, facets, sorting, pagination, freshness.
- `storefront-discovery`: layout and navigation, homepage, listing and category pages, vendor storefronts.
- `reviews`: product reviews and ratings, vendor ratings, moderation.
- `wishlist`: wishlist and recently viewed products.
- `customer-account`: account overview, profile, address book, business account integration.

### Modified Capabilities
- `catalog`: the listing moves to `/search`; the supplier filter becomes a vendor facet; the product page gains a
  gallery, specifications, reviews, a vendor card, related and recently viewed products.
- `cart`: lines grouped by seller, move to wishlist.
- `buyer-orders`: order tracking timeline, restyled history.

## Impact

- **Actors:** anonymous shoppers and customers. **Channels:** both; every listing and search is scoped to the
  request's publishable key.
- **Backend:**
  - New modules `search` and `engagement`, with migrations. `search` adds the `pg_trgm`, `unaccent` and
    `fuzzystrmatch` extensions.
  - Store routes listed above; admin routes for review moderation; subscribers and a scheduled job; `search:reindex`.
  - Seed: gallery images, reviews, and an index rebuild.
- **Storefront:** every shop page rebuilt; new dependencies `tailwindcss`, `@tailwindcss/postcss`, `lucide-react`,
  `clsx`, `tailwind-merge` and `class-variance-authority`. Existing `data-testid` hooks are kept. The vendor portal is
  unchanged apart from shared fixes.
- **Admin extension:** a Reviews section on the Approvals page.
- **Tests:** unit tests for search parameters, correction and URL state; HTTP specs for search, home, vendors, reviews
  and wishlist; a Playwright spec for the storefront at desktop and mobile sizes; the demo spec updated.
- **README:** shopper features, search, reindexing.
- **Unchanged:** checkout and payment (COD keeps working) and authentication. `design.md` is required.

## Decisions requiring approval

1. **D5 delivery:** UI primitives live in the storefront (`src/components/ui`), built in the shadcn style on Tailwind
   without Radix. Moving them into a `packages/ui` workspace is deferred to Phase 4, when the vendor portal app becomes
   a second consumer.
2. **Reviews publish immediately**, and admins can hide them afterwards (post-moderation), instead of waiting for
   approval.
3. **Recently viewed is per browser** (a cookie), not stored on the account.
4. **The wishlist requires sign-in**, like the cart.
5. **Listing prices come from the search read model**, which holds the store currency's prices; product pages and the
   cart keep Medusa's calculated prices. They can differ only once price lists or promotions exist (Phase 5).

## Out of Scope (later phases)

- Checkout changes, coupons and promotions, Razorpay, pincode serviceability (Phase 3).
- Password reset and email notifications, newsletter, content and help pages, Q&A (Phase 3 or 6).
- Seller-level reviews (only aggregated from product reviews), buyer–seller messaging, multi-language UI.
- Any chatbot UI. The search and catalog APIs stay documented for the future assistant (`docs/RAG_ARCHITECTURE.md`).
