# checkout Specification

## Purpose
Turns a signed-in shopper's cart into one native Medusa order, paid by PayPal sandbox capture or by invoice, and immediately routes it to vendors through a single custom endpoint.

## Requirements

### Requirement: Two-step checkout
Checkout SHALL first save a shipping address (also used as billing) on the cart, pre-filled from the account, and only then show the payment step.

#### Scenario: Payment step needs an address
- **WHEN** the shopper opens `/cart?step=payment` before saving an address
- **THEN** the address step is shown instead

### Requirement: Checkout endpoint preconditions
`POST /store/marketplace/checkout` with `{ cart_id, payment? }` SHALL require a customer token and SHALL refuse, before creating any order: a cart the caller doesn't own (404), a completed cart, an empty cart, a cart without a shipping address, and a cart with any line not mapped to an active offer of an active vendor.

#### Scenario: Cart of another customer
- **WHEN** a customer submits another customer's cart id
- **THEN** the response is 404 and no order is created

#### Scenario: Already completed cart
- **WHEN** the cart was already checked out
- **THEN** the request is refused with "Cart is already completed" and no second order is created

### Requirement: Order creation
On success the endpoint SHALL add the first available shipping option if none is set, create the payment session for the chosen method, complete the cart with Medusa's cart-completion flow (one order, inventory reserved per line), route the order to vendors, and return the buyer order view, which excludes internal economics.

#### Scenario: Mixed-vendor cart
- **WHEN** a valid Business-channel cart with lines from three vendors is checked out by invoice
- **THEN** exactly one order is created with three vendor suborders, the admin order view's `reconciliation.reconciles` is true, and the checkout response has no `reconciliation` field

### Requirement: Payment methods
The server SHALL accept COD in either channel when the cart's region enables it; invoice only for Business-channel carts of verified business customers; and PayPal only when it can verify it. Any other choice SHALL be refused with 400 `payment_method_not_allowed` before an order exists. An omitted `payment` SHALL mean invoice. Invoice and COD SHALL charge nothing at checkout. The payment step SHALL offer only methods the server accepts.

#### Scenario: Consumer cart paid by invoice through the API
- **WHEN** a customer submits `POST /store/marketplace/checkout` with `payment: {method: "invoice"}` (or no `payment`) for a Consumer-channel cart
- **THEN** the response is 400 with code `payment_method_not_allowed`, and no order, suborder or payment is created

#### Scenario: Consumer channel with PayPal configured
- **WHEN** a Consumer-channel shopper reaches the payment step and the backend reports PayPal as available
- **THEN** only the PayPal option is offered

#### Scenario: Business channel
- **WHEN** a verified business customer reaches the payment step in the Business channel
- **THEN** "Pay by invoice" is offered, plus PayPal when the backend reports PayPal as available, plus COD in a region that enables it

#### Scenario: Consumer channel without an available method
- **WHEN** a Consumer-channel shopper reaches the payment step, PayPal is not available and the region has no COD
- **THEN** the step shows "No payment method is available for this channel right now" and no submit button

#### Scenario: Consumer COD in the India region
- **WHEN** a Consumer-channel shopper with an INR cart reaches the payment step
- **THEN** "Cash on delivery" is offered and placing the order succeeds

### Requirement: PayPal capture verification
For PayPal, the backend SHALL read the PayPal order from PayPal's API with its credentials and complete the order only if the order and its capture are `COMPLETED`, the capture equals the cart total and currency, and `custom_id` equals the cart id. Values reported by the client other than the PayPal order id SHALL be ignored. The provider SHALL refuse to start with a non-sandbox API URL.

#### Scenario: Wrong amount
- **WHEN** the PayPal capture amount differs from the cart total
- **THEN** checkout is refused and no order is created

#### Scenario: Forged status from the client
- **WHEN** the checkout body reports `paypal_status: "COMPLETED"` and the cart total, but PayPal's API returns the order as `APPROVED` (not captured)
- **THEN** checkout is refused and no order is created

#### Scenario: Capture made for another cart
- **WHEN** the PayPal order's `custom_id` is a different cart id
- **THEN** checkout is refused and no order is created

#### Scenario: Order cannot be created after capture
- **WHEN** Medusa cancels a captured PayPal payment because the order could not be created
- **THEN** the capture is refunded in full through PayPal's API

### Requirement: Shopper confirmation
After a successful checkout the storefront SHALL clear the channel's cart cookie and show `/orders/<id>?placed=1`; on failure it SHALL return to the payment step with the error message. A progress overlay SHALL prevent double submission in the UI.

#### Scenario: Invoice success
- **WHEN** a business shopper pays by invoice
- **THEN** they land on the order page with a thank-you message and the cart badge shows 0

### Requirement: PayPal availability
PayPal SHALL be offered only when the backend has both a PayPal client id and a client secret. `GET /marketplace/storefront-config` SHALL report `payments.paypal: true` exactly then. Without both, a PayPal checkout SHALL be refused with code `payment_method_not_allowed` and no order SHALL be created.

#### Scenario: Backend without a PayPal secret
- **WHEN** the backend has a PayPal client id but no client secret, and a customer submits a PayPal checkout body
- **THEN** the response is 400 with code `payment_method_not_allowed`, no order is created, and the storefront config reports `payments.paypal: false`

#### Scenario: Backend with id and secret
- **WHEN** both values are configured
- **THEN** the storefront config reports `payments.paypal: true` and the payment step offers PayPal

## Evidence
- `backend/integration-tests/http/marketplace-checkout.spec.ts`: one parent order + suborders, reconciliation, not-owned cart refused.
- `backend/src/modules/paypal/__tests__/paypal-provider.unit.spec.ts`: sandbox-only; refused without a secret; status, capture status, amount, currency and cart binding read from PayPal's API, never from the client; refund on cancel.
- `backend/integration-tests/http/security.spec.ts`: forged PayPal checkout refused with no order; storefront config reports PayPal availability; invoice refused for Consumer carts (explicit and omitted) and accepted for Business; checkout response carries no economics.
- `backend/src/modules/marketplace/__tests__/checkout-rules.unit.spec.ts`: payment methods per channel. The payment-step notice was checked in the browser (archived change `2026-11-12-harden-authentication-and-access-control`, task 7.3).

## Known Gaps
- PayPal is still captured in the browser before the order exists (verified server-side afterwards); server-side create/authorise/capture and webhooks are not built, and PayPal leaves the India checkout in Phase 3 (D10).
- "Consumer channel with PayPal configured" (only PayPal offered) has not been exercised in a browser with real sandbox credentials.
- Vendor routing runs synchronously in the request; no tax rates; shipping is the first free option.
- Server-side duplicate-submit protection relies on Medusa's cart completion and the completed-cart check; no explicit idempotency key from the client.
