## MODIFIED Requirements

### Requirement: Order creation
On success the endpoint SHALL add the first available shipping option if none is set, create the payment session for the chosen method, complete the cart with Medusa's cart-completion flow (one order, inventory reserved per line), route the order to vendors, and return the buyer order view, which excludes internal economics.

#### Scenario: Mixed-vendor cart
- **WHEN** a valid Business-channel cart with lines from three vendors is checked out by invoice
- **THEN** exactly one order is created with three vendor suborders, the admin order view's `reconciliation.reconciles` is true, and the checkout response has no `reconciliation` field

### Requirement: Payment methods
The server SHALL accept invoice only for carts in the `business` sales channel, and PayPal only when it can verify it. Any other choice SHALL be refused with HTTP 400, code `payment_method_not_allowed`, before any order is created. An omitted `payment` SHALL mean invoice. Invoice SHALL use Medusa's system provider and charge nothing. The payment step SHALL offer only methods the server accepts.

#### Scenario: Consumer cart paid by invoice through the API
- **WHEN** a customer submits `POST /store/marketplace/checkout` with `payment: {method: "invoice"}` (or no `payment`) for a Consumer-channel cart
- **THEN** the response is 400 with code `payment_method_not_allowed`, and no order, suborder or payment is created

#### Scenario: Consumer channel with PayPal configured
- **WHEN** a Consumer-channel shopper reaches the payment step and the backend reports PayPal as available
- **THEN** only the PayPal option is offered

#### Scenario: Business channel
- **WHEN** a Business-channel shopper reaches the payment step
- **THEN** "Pay by invoice" is offered, plus PayPal when the backend reports PayPal as available

#### Scenario: Consumer channel without an available method
- **WHEN** a Consumer-channel shopper reaches the payment step and PayPal is not available
- **THEN** the step shows "No payment method is available for this channel right now" and no submit button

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

## ADDED Requirements

### Requirement: PayPal availability
PayPal SHALL be offered only when the backend has both a PayPal client id and a client secret. `GET /marketplace/storefront-config` SHALL report `payments.paypal: true` exactly then. Without both, a PayPal checkout SHALL be refused with code `payment_method_not_allowed` and no order SHALL be created.

#### Scenario: Backend without a PayPal secret
- **WHEN** the backend has a PayPal client id but no client secret, and a customer submits a PayPal checkout body
- **THEN** the response is 400 with code `payment_method_not_allowed`, no order is created, and the storefront config reports `payments.paypal: false`

#### Scenario: Backend with id and secret
- **WHEN** both values are configured
- **THEN** the storefront config reports `payments.paypal: true` and the payment step offers PayPal
