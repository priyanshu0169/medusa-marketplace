## MODIFIED Requirements

### Requirement: Backend unavailable at bootstrap
If the bootstrap request fails, the storefront SHALL NOT render shop pages with partial data. It SHALL show an error page titled "We can't reach the store right now" with a "Try again" action, and SHALL NOT show the backend URL, stack traces or raw error messages to the shopper.

#### Scenario: Backend stopped
- **WHEN** the backend is not reachable and a shopper opens `/`
- **THEN** the page shows "We can't reach the store right now" and a "Try again" button, and contains no backend URL or stack trace

#### Scenario: Backend comes back
- **WHEN** the backend is running again and the shopper presses "Try again"
- **THEN** the requested shop page renders normally without a full browser reload
