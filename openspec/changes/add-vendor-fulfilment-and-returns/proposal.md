# Proposal: Add vendor fulfilment, cancellation and returns

> Status: **approved conditionally, revision 2** (Phase 3, vendor UI in Phase 4). D1 needs a technical proof first. Specs, design and tasks
> for the order system are written **after** the proof; if it fails, the separate-vendor-orders alternative is evaluated and you decide.

## Why

Order splitting stops at accept/reject. A vendor can't ship, add tracking, cancel or handle a return. Shoppers can't track packages, cancel
or return. Routing also runs synchronously inside checkout, so a slow vendor integration slows the shopper's request.

## What Changes

- **Step 1, D1 technical proof:**
  - `order-operations-proof.spec.ts` exercises Medusa's native workflows on one three-vendor order.
  - It checks independent vendor fulfilment, partial shipment, vendor-specific cancellation, partial returns and partial refunds, and order and payment status synchronisation. The criteria are P1–P6 in `docs/PROPOSED_ARCHITECTURE.md` D1.
  - The result and the decision go into `design.md`. Nothing below is built until the proof passes or you choose the alternative.
- **Payments (D10):**
  - A COD provider that captures on delivery.
  - A Razorpay test-mode provider: the server creates the Razorpay order, verifies the HMAC signature, fetches the payment from Razorpay's API, and handles webhooks with signature checks.
  - Client-reported payment status is never trusted.
  - The PayPal provider is removed from checkout.
- **Suborder state machine:**
  - States: `pending → accepted → processing → shipped → delivered → completed`, plus `rejected`, `cancelled`, `return_requested`, `partially_returned`, `returned` and `needs_review`.
  - Allowed transitions live in a pure function. Every transition is a workflow with a lock on the suborder and writes an event (actor, from, to, reason).
- **Async routing:** checkout completes the cart and returns. `routeOrderToVendors` runs in the worker from an `order.placed` subscriber and stays idempotent, as today. The order page already polls.
- **SLA:** pending suborders auto-reject after a configurable time (default 48 h) through an hourly job, and the shopper is refunded for those lines.
- **Vendor fulfilment** uses native Medusa workflows on the parent order, limited to the vendor's lines and stock location:
  - create fulfilment;
  - create shipment with carrier and tracking number;
  - mark delivered. This is a manual demo action; carrier webhooks are a follow-up.
- **Cancellation:**
  - The shopper can cancel lines that haven't shipped.
  - Vendors and admins can cancel with a reason.
  - It is implemented as an order edit plus a refund of the difference through the parent payment.
- **Returns:**
  - The shopper requests a return within the return window (default 7 days after delivery), per line and quantity, with a reason.
  - The vendor receives and inspects the items; the admin approves the refund.
  - Native return workflows; the refund goes through the parent payment.
  - Ledger reversal comes with `add-commission-rules-and-payouts`.
- **Tracking timeline** on the buyer order page, built from suborder events and shipment tracking.
- **Notifications:** email and in-app on accept, ship, deliver, cancel, return and refund.
- **BREAKING:**
  - `vendor_suborder.status` gains values. Callers that switch on status (storefront `order-status.ts`, admin marketplace page, vendor inbox, HTTP tests) are updated, and unknown values render as "Processing".
  - `POST /store/marketplace/checkout` no longer contains routing outcomes in its response; the order page fetches them. Callers: storefront checkout action, HTTP tests.
- **Risk:** if the proof fails, separate vendor orders need a different checkout, payment collection and reservation design (+2–4 weeks, `docs/FEATURE_ROADMAP.md`).

## Capabilities

### New Capabilities
- `order-fulfilment`: suborder states, fulfilment, shipment, delivery, SLA.
- `returns-and-refunds`: cancellation, return requests, receiving, refunds.

### Modified Capabilities
- `vendor-order-routing`: asynchronous routing from `order.placed`; new statuses.
- `buyer-orders`: tracking timeline, cancel and return actions, new shopper-facing statuses.
- `vendor-portal`: fulfil, ship, deliver, cancel and returns.

## Impact

- **Actors:** customer, vendor member, admin. **Channels:** both.
- **Backend:**
  - `marketplace` module: suborder columns and the new `vendor_suborder_event`. Migration that maps existing statuses one to one.
  - Workflows: accept, fulfil, ship, deliver, cancel, request return, receive return, refund.
  - Subscriber `order.placed`; scheduled job `suborder-sla`.
  - Routes:
    - customer: `POST /store/marketplace/orders/:id/cancel`, `POST /store/marketplace/orders/:id/returns`, `GET /store/marketplace/returns`;
    - vendor: `POST /vendors/me/suborders/:id/fulfil`, `…/ship`, `…/deliver`, `…/cancel`, `GET /vendors/me/returns`, `POST /vendors/me/returns/:id/receive`;
    - admin: `POST /admin/marketplace/suborders/:id/cancel`, `GET /admin/marketplace/returns`, `POST …/:id/approve`, `POST …/:id/refund`.
- **Storefront:** order tracking timeline, cancel and return flows.
- **Vendor portal:** fulfilment screens (part 2).
- **Admin extension:** returns queue; suborder actions.
- **Seed:** orders in every state.
- **README:** order lifecycle.
- **Touches checkout, payment** (refunds), **vendor routing and inventory** (fulfilment consumes reservations; returns restock). **design.md required.**

## Dependencies

- `establish-nexamart-platform-foundation` (worker, Redis), `harden-authentication-and-access-control` (payment rules), `build-marketplace-catalog` (vendor stock locations), `expand-vendor-management` (members).

## Out of Scope

- Carrier integrations (Shiprocket and others), label printing and NDR/RTO handling.
- Exchanges and claims.
- Disputes and A-to-z-style guarantees.
