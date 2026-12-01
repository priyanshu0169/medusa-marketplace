## Purpose
The signed-in customer's own area: the account overview, profile, address book and business account, on Medusa's customer APIs.

## ADDED Requirements

### Requirement: Account overview
`/account` SHALL show the signed-in customer's name and email, their latest orders, business verification status, saved addresses count, wishlist count and recently viewed products, with links to each section. Signed-out visitors SHALL be sent to sign in and returned.

#### Scenario: Signed-out visitor
- **WHEN** a signed-out visitor opens `/account`
- **THEN** they are sent to `/login` with `returnTo=/account`

### Requirement: Profile
`/account/profile` SHALL let the customer change first name, last name, phone (Indian mobile format +91 followed by 10 digits) and company name through Medusa's `POST /store/customers/me`, with field errors shown inline. The email SHALL be shown but not editable.

#### Scenario: Invalid phone
- **WHEN** the customer saves phone "12345"
- **THEN** the field shows "Enter a 10-digit mobile number" and nothing is saved

### Requirement: Address book
`/account/addresses` SHALL list the customer's addresses and let them add, edit and delete addresses and choose a default shipping address, through Medusa's customer address APIs. Indian addresses SHALL require name, address line, city, state (from the list of states), a 6-digit PIN code and a mobile number. The default address SHALL prefill checkout.

#### Scenario: Add a default address
- **WHEN** the customer adds an address in Pune with PIN 411001 and marks it default
- **THEN** it is listed as default and the next checkout's address form is prefilled with it

#### Scenario: Invalid PIN code
- **WHEN** the PIN code is "4110"
- **THEN** the field shows "Enter a 6-digit PIN code" and nothing is saved

### Requirement: Business account integration
The account area SHALL include the business verification page from Phase 1, show the verification status in the overview, and link to it from the Business channel's payment notice.

#### Scenario: Verified business
- **WHEN** a verified business customer opens `/account`
- **THEN** the overview shows "Verified business" with the legal name
