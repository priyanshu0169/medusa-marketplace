# Proposal: Improve storefront error handling

## Why

The storefront has no error boundaries (`error.tsx`, `not-found.tsx` or `global-error.tsx` exist nowhere). When the Medusa backend is stopped or a Store API call fails, shoppers get Next.js's unbranded default error page with no way to retry. An unknown order id gives the same generic error instead of a "not found" page. Reviewers hit this whenever the demo's backend restarts.

## What Changes

- Add an app-level error page that is shown when the shop can't load at all (backend unreachable during bootstrap). It offers "Try again" and never shows internal URLs or stack traces.
- Add a shop-level error state so that a failed catalog, cart or orders request renders inside the normal shop header and footer, with "Try again".
- Show a "We couldn't find that order" page when the backend answers 404 for `/orders/<id>`. The page is the same for unknown ids and other shoppers' orders, so it doesn't reveal which orders exist.
- Add a backend HTTP test that locks in the existing contract the storefront relies on: `GET /store/marketplace/orders/:id` returns 404 for a nonexistent id. No backend behavior changes.

## Capabilities

### New Capabilities
- None.

### Modified Capabilities
- `storefront-channels`: the "Backend unavailable at bootstrap" requirement changes from the default error page to a friendly, retryable error page.
- `catalog`: adds a requirement for the catalog load-failure state.
- `buyer-orders`: adds a requirement for the unknown/not-owned order page.

## Impact

- **Backend**: module/model/migration not affected; workflow not affected; API routes not affected (behavior unchanged); link not affected. One assertion added to `backend/integration-tests/http/marketplace-checkout.spec.ts`.
- **Storefront**: new error and not-found route files under `src/app/` and `src/app/(shop)/`; the order detail page maps a 404 from the backend to Next's not-found handling; styles added to `src/app/globals.css`. No server action changes.
- **Admin extension**: not affected. **Seed/scripts**: not affected.
- **README**: one line under "Shopper experience" describing the error states.
- **Actors**: anonymous and customer shoppers in both the Business and Consumer channels. The vendor portal (`/vendor`) is covered only by the app-level page, because it shares the root segment.
- **APIs**: no endpoint added or changed, and nothing **BREAKING**.
- Touches checkout, payment, vendor routing, inventory or authentication: **no**. design.md is still included because the change spans the backend contract and several Next.js segments.

## Out of Scope

- Vendor-portal-specific error pages and server-action error handling (actions already return errors as values or via `?error=`).
- Retrying failed requests automatically, offline mode or caching the catalog.
- Error reporting to an external service; logging stays at Next.js's server log.
- A custom 404 page for unmatched URLs (`global-not-found`).
