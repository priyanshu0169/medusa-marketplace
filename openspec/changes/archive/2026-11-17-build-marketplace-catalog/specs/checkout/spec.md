## MODIFIED Requirements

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
