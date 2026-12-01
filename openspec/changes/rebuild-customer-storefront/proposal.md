# Proposal: Rebuild the customer storefront

> Status: **approved scope, revision 2**. Part 1 runs in Phase 2 (storefront); part 2 runs in Phase 3 (checkout UI, with
> `add-vendor-fulfilment-and-returns`). Specs, design and tasks are written at the start of Phase 2. That timing lets D11 (search) be confirmed
> by its spike, and the capabilities touched by Phase 0 and Phase 1 be archived first, so these deltas are written against them.
> It will be split into smaller changes (`storefront-discovery`, `customer-account`, `storefront-checkout`) when its specs are written.
>
> **Moved (Phase 2):** part 1 is specified and built in `build-customer-storefront` (search per the D11 spike, homepage, listing, product page, vendor storefronts, reviews, wishlist, recently viewed, cart grouping, customer account). Coupons, password reset, notifications, newsletter and content pages stay here for later phases with part 2.

## Why

The shop has 7 pages, plain CSS and no navigation, search, imagery, reviews or account features. NexaMart must look and work like a commercial
Indian marketplace, with every element backed by real APIs and no dead links or placeholder buttons.

## What Changes

**Part 1 (Phase 2):**
- **Design system (D5):** npm workspaces at the root and `packages/ui` (Tailwind CSS + shadcn/ui primitives, Lucide icons, tokens, light and dark themes). The storefront moves onto it page by page.
- **Layout:** header with search, category menu, account, wishlist and cart; mobile navigation; footer whose links point only to real pages.
- **Homepage** from `GET /store/marketplace/home`: banners from campaigns, featured categories, trending, best sellers, new arrivals, featured vendors, newsletter signup (double opt-in).
- **Listing and search:**
  - Filters: category, brand, vendor, price, rating, availability.
  - Sorting and pagination kept in the URL; typeahead suggestions; a results page; empty and error states.
- **Product page:** image gallery, specifications, variants (existing), price and discount, stock, vendor card, reviews (summary, list, write), related and recently viewed products, wishlist toggle.
- **Vendor storefronts:** `/vendors/<slug>` with profile, rating, products, delivery and return info.
- **Cart:** vendor-grouped, with quantity updates and coupon apply/remove using native promotions.
- **Wishlist.**
- **Customer account:**
  - Profile and address book.
  - Password change, plus password reset through Medusa's `auth.password_reset` event. Delivered by a new SMTP notification provider that sends to Mailpit locally.
  - Order history.
  - Notifications.
- **Content pages:** policies and FAQs as `content_page` records, served by `GET /store/marketplace/content` and rendered at `/help/<slug>`. This is also the future chatbot's knowledge source (`docs/RAG_ARCHITECTURE.md`).

**Part 2 (Phase 3):**
- **Checkout UI:** address book selection, pincode serviceability, shipping per vendor group, payment by COD, Razorpay test mode (Razorpay Checkout widget) or invoice (business only), order summary and confirmation.
- **PayPal is removed** from the payment step.
- **Order pages:** tracking timeline, cancel and return requests, returns and refunds status (APIs from `add-vendor-fulfilment-and-returns`).

**BREAKING (part 2):**
- The checkout body changes from PayPal to COD/Razorpay (`docs/API_DESIGN.md` §2.2). Callers: storefront actions and payment step, HTTP tests, e2e.
- `/vendor` pages leave the storefront in Phase 4 (`build-vendor-portal-app`).

## Capabilities

### New Capabilities
- `storefront-discovery`: homepage, listing, search UI, vendor storefronts.
- `reviews`: product reviews and moderation states.
- `wishlist`: wishlist and recently viewed.
- `customer-account`: profile, addresses, password reset, notifications.
- `content-pages`: policies, FAQs, help pages and the content API.

### Modified Capabilities
- `catalog`: product page extras.
- `cart`: vendor grouping, coupons.
- `checkout` (part 2): addresses, serviceability, COD/Razorpay, PayPal removed.
- `buyer-orders` (part 2): tracking, cancel, return.
- `buyer-accounts`: password reset, profile.

## Impact

- **Actors:** anonymous, customer. **Channels:** consumer (default) and business (D4 pending).
- **Backend:**
  - New `engagement` module (reviews, Q&A, wishlist, recently viewed, newsletter).
  - `platform.content_page` and the SMTP notification provider.
  - Routes in `docs/API_DESIGN.md` §2.2.
- **Storefront:** every page rebuilt. `data-testid` hooks are kept or remapped in `e2e/`.
- **Admin extension:** review moderation and the content editor, delivered by `build-admin-operations-dashboard`. Until then the seed provides content.
- **Seed:** reviews, promotions, content pages.
- **README:** shopper features, Mailpit.
- **Touches checkout, payment** (part 2) **and authentication** (password reset). `design.md` required; it cites the Next.js docs per `config.yaml`.

## Dependencies

- Phase 0 changes archived.
- `build-marketplace-catalog` (categories, brands, attributes, search, INR).
- Part 2 depends on `add-vendor-fulfilment-and-returns` (the D1 proof passed).

## Out of Scope

- Guest checkout. Buyer–seller messaging. Seller reviews. Multi-language UI.
- Any chatbot UI (deferred).
