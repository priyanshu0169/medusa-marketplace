# Proposal: Build the admin operations dashboard

> Status: **approved scope, revision 2** (Phase 6). The admin surface itself, D6 (Medusa Admin with extensions), is **pending your review**.
> Specs, design and tasks are written at the start of Phase 6, after D6 is decided. Staff roles (D7, approved) moved here from
> `harden-authentication-and-access-control`.

## Why

Admins have one "Marketplace" page. They can't see GMV, revenue, conversion or trends, and every admin user can do everything. The open-source
Medusa build has no roles; its RBAC module is Enterprise-licensed. They also can't:
- moderate products or reviews;
- manage commissions or payouts;
- process returns;
- read an audit log;
- edit policies and FAQs.

## What Changes

- **Staff roles (D7):**
  - Roles: `super_admin`, `operations`, `catalog_moderator`, `finance` and `support`, stored as `staff_role_assignment`.
  - A permission map in code and a **default-deny** middleware on `/admin/marketplace/*`.
  - A deny-list guard on sensitive native routes (`/admin/users`, `/admin/api-keys`, payment refunds).
  - Pages show a "no access" state, because the Medusa Admin sidebar can't hide entries.
- **Audit log:** an append-only `audit_event` for staff and vendor state changes, written through one helper used by the workflows. It has a viewer page with filters.
- **Overview:**
  - KPIs for a period: GMV, net revenue, orders, customers, vendors, AOV, conversion rate (from first-party events).
  - Pending approvals, orders and refunds.
  - Revenue trend, top vendors, best-selling products, recent transactions.
- **Management pages** (UI routes, if D6 is approved):
  - vendors, product approvals, brands and attributes;
  - orders and suborders; customers (marketplace stats widget plus native pages);
  - commissions, payouts and ledger;
  - inventory (low stock across vendors); promotions (native pages plus vendor-funded attribution);
  - returns and refunds, review moderation, support tickets;
  - content (policies, FAQs, help);
  - platform settings, reports (CSV).
- **Analytics:** `POST /store/marketplace/events` (no PII, rate-limited), plus the nightly `daily-metrics` job and a manual rebuild.

## Capabilities

### New Capabilities
- `staff-access`: roles, permissions, guarded native routes.
- `audit-log`: audit events and the viewer.
- `admin-dashboard`: KPIs, charts, reports.
- `analytics`: first-party events and rollups.
- `support-desk`: tickets and messages.

### Modified Capabilities
- `content-pages` (created by `rebuild-customer-storefront`): admin editing and publishing.

## Impact

- **Actors:** admin staff by role; customers and vendors indirectly (tickets, events).
- **Backend:**
  - `platform` module: `staff_role_assignment`, `audit_event`, `analytics_event`, `daily_metric`, `platform_setting`.
  - `support` module.
  - Routes in `docs/API_DESIGN.md` §4; job `daily-metrics`.
- **Admin extension:** about 15 UI routes and 2 widgets (if D6 is approved).
- **Seed:** staff users per role and history at scale (with the seed change, part 2).
- **README:** admin guide and roles.
- **Touches authentication/authorization** (permissions) **and payment** (refunds). `design.md` required.

## Dependencies

- `add-commission-rules-and-payouts`, `add-vendor-fulfilment-and-returns`, `rebuild-customer-storefront` (content pages).

## Out of Scope

- A separate admin app (the D6 alternative).
- BI exports.
- Automatic vendor suspension.
- An AI knowledge-base page (deferred).
