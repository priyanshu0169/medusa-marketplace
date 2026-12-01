# Proposal: Build the vendor portal app

> Status: **approved scope, revision 2** (Phase 4). D5 is approved. Specs, design and tasks are written at the start of Phase 4, against the specs archived by the earlier phases.

## Why

The vendor portal is five pages inside the shop: login, register, an order inbox, a product list and CSV upload. Vendors can't see sales,
manage variants, images or stock per location, fulfil and ship, handle returns, answer reviews or questions, see earnings and payouts, manage
their team, or contact support. It also shares the shop's origin, bundle and cookies.

## What Changes

- **New app** `vendor-portal/` (Next.js 16, Tailwind + shadcn/ui from `packages/ui`) on **8001**, with its own HTTP-only cookie.
  - The shop's `/vendor` routes redirect to it.
  - Existing vendor flows move over with their behaviour unchanged: register, login, inbox decisions, product edit and CSV upload.
- **Navigation:** Dashboard, Orders, Products, Inventory, Returns, Reviews & Q&A, Earnings, Payouts, Team, Profile & documents, Support and Notifications.
- **Dashboard:** sales, orders, AOV, pending actions (SLA due), low stock, rating and recent orders, with period filters.
- **Products:** list with moderation status and filters; create and edit with options and variants, prices, images, category, brand and attributes; submit for approval; CSV import with preview (variants and image URLs).
- **Inventory:** stock per variant at the vendor's location, a low-stock threshold, and bulk update.
- **Orders:** inbox with filters; detail with lines, ship-to, timeline, and accept, reject, fulfil, ship (tracking), deliver and cancel actions.
- **Returns:** receive and inspect. **Reviews and Q&A:** reply and answer.
- **Earnings and payouts** (with `add-commission-rules-and-payouts`): held, available and paid amounts, commission breakdown, statements.
- **Team** (owner only): invite, change role, disable. Roles change which actions are visible, and the backend enforces them.
- **Vendor password reset** and email notifications (new order, SLA warning, approval, payout).
- **Isolation tests:** every `/vendors/me/*` route is called with a second vendor's ids and must answer 404.
- **BREAKING:** vendor portal URLs move from `:8000/vendor/*` to `:8001/*`. Callers: e2e demo and README; redirects keep old links working.

## Capabilities

### New Capabilities
- None. Reuses `vendor-portal`.

### Modified Capabilities
- `vendor-portal`: new app, dashboard, products with variants and images, inventory, fulfilment, returns, reviews, earnings, team, support.

## Impact

- **Actors:** vendor members (owner, manager, staff). **Channels:** not channel-specific.
- **Backend:** vendor routes in `docs/API_DESIGN.md` §3. Most come from the catalog, fulfilment, finance and vendor-management changes; this change adds `GET /vendors/me/dashboard`, `GET/POST /vendors/me/inventory`, `POST /vendors/me/products/:id/submit` and `POST /vendors/me/products/import`.
- **Storefront:** `/vendor/*` removed and redirected.
- **Admin extension:** not affected.
- **Seed:** vendor members and demo data per vendor.
- **README:** vendor portal URL and accounts.
- **Touches authentication** (new cookie and origin, CORS) **and inventory. design.md required.**

## Dependencies

- `establish-nexamart-platform-foundation`, `expand-vendor-management`, `build-marketplace-catalog`, `add-vendor-fulfilment-and-returns`.

## Out of Scope

- A mobile app.
- Vendor-to-customer chat.
- Advertising and sponsored listings.
