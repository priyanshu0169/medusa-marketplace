# business-verification Specification

## Purpose
How a customer becomes a verified business (GSTIN application, checks and admin review) and how that status gates the Business channel and pay-by-invoice.

## Requirements

### Requirement: Business verification application
A signed-in customer SHALL be able to apply once for business verification with legal name, GSTIN and state through `POST /store/marketplace/business-verification`, and read their status through `GET /store/marketplace/business-verification`. A new application SHALL be `pending`. A rejected customer MAY apply again; a pending or approved one SHALL NOT.

#### Scenario: Apply with a valid GSTIN
- **WHEN** a customer submits legal name "Shree Ganesh Traders", GSTIN "27AAPFU0939F1ZV" and state "MH"
- **THEN** the response is 201 with status `pending`, and `GET` returns the same application

#### Scenario: Second application while pending
- **WHEN** the same customer applies again while the first application is pending
- **THEN** the response is 409 and no second application exists

#### Scenario: Not signed in
- **WHEN** an anonymous client calls `POST /store/marketplace/business-verification`
- **THEN** the response is 401

### Requirement: GSTIN validation
A GSTIN SHALL be 15 characters: a 2-digit state code from 01–38, 10 PAN characters (5 letters, 4 digits, 1 letter), one entity character, the letter `Z`, and a check character computed with the GSTIN base-36 checksum. The state code SHALL match the submitted state. Invalid input SHALL be refused with 400 and no application is created.

#### Scenario: Wrong check character
- **WHEN** a customer submits "27AAPFU0939F1ZA" (correct format, wrong check character)
- **THEN** the response is 400 with "GSTIN check digit doesn't match" and nothing is stored

#### Scenario: State mismatch
- **WHEN** a customer submits the valid Karnataka GSTIN "29AAPFU0939F1ZR" with state "MH"
- **THEN** the response is 400 with "GSTIN state code doesn't match the state"

### Requirement: Admin review
`GET /admin/marketplace/business-verifications` SHALL list applications, newest first, filterable by status. `POST /admin/marketplace/business-verifications/:id/review` with `{decision, note?}` SHALL approve or reject a pending application; rejecting SHALL require a note of at least 3 characters. Approving SHALL add the customer to the customer group "Verified businesses"; rejecting SHALL remove them if present.

#### Scenario: Approve
- **WHEN** an admin approves a pending application
- **THEN** its status is `approved` with the reviewer and time recorded, and the customer belongs to "Verified businesses"

#### Scenario: Review twice
- **WHEN** an admin reviews an application that is already approved
- **THEN** the response is 409 and nothing changes

### Requirement: Business channel checkout needs verification
Checkout of a Business-channel cart SHALL be refused with 400 and code `business_verification_required` unless the customer is in "Verified businesses". Pay by invoice SHALL additionally require that membership. Consumer-channel checkout SHALL NOT require it.

#### Scenario: Unverified customer in Business
- **WHEN** an unverified customer checks out a Business-channel cart by invoice
- **THEN** the response is 400 with code `business_verification_required` and no order is created

#### Scenario: Verified customer pays by invoice
- **WHEN** a verified business customer checks out a Business-channel cart by invoice
- **THEN** the order is created

### Requirement: Storefront business page
The storefront SHALL offer `/account/business`, where a signed-in customer sees their verification status or the application form. On a Business-channel payment step, an unverified customer SHALL see "Verify your business to buy in the Business channel" with a link to that page instead of payment options.

#### Scenario: Unverified shopper at payment
- **WHEN** an unverified customer reaches the payment step in the Business channel
- **THEN** the step shows the verification notice and link, and no submit control
