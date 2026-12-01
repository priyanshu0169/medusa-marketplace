# Design: Improve storefront error handling

## Context

See proposal.md (Why). Facts that drive the design:

- `src/app/(shop)/layout.tsx` calls `getContext()`, which calls `getStorefrontConfig()`. When the backend is down, that throws in the **shop layout**, before any shop page renders.
- Pages call the JS SDK, which throws `FetchError` (exported by `@medusajs/js-sdk`) with a numeric `status`.
- The backend already returns 404 for an order that doesn't belong to the caller (tested in `marketplace-checkout.spec.ts`). For a nonexistent id, the route throws `MedusaError.Types.NOT_FOUND`, which the code shows maps to 404, but no test covers it.
- `(shop)/loading.tsx`, `cart/loading.tsx` and `orders/loading.tsx` exist, so these routes stream.

Next.js 16 docs read (`storefront/node_modules/next/dist/docs/01-app/`):
- `03-api-reference/03-file-conventions/error.md`: `error.js` must be a Client Component and receives `error` and **`retry`** (not `reset`). It wraps the segment's page, nested layouts, `loading` and `not-found`, but **not the layout of its own segment**; root-layout errors need `global-error.js`. Server Component errors reach the client in production as a generic message plus `error.digest`.
- `03-api-reference/03-file-conventions/not-found.md`: `not-found.js` renders when `notFound()` is called in the segment. Once streaming has started, the HTTP status stays 200 and Next injects `noindex`.
- `01-getting-started/10-error-handling.md`: model expected errors as values, and use error boundaries for uncaught exceptions.

## Goals / Non-Goals

**Goals:** a branded-as-possible, retryable error UI for each failure point, a correct not-found page for orders, and no leaked internals.

**Non-Goals:** changing backend responses, the vendor portal UX, or the root layout (it fetches nothing).

## Decisions

1. **`src/app/error.tsx` handles bootstrap failure.** The shop layout is in the `(shop)` segment, so its errors bubble to the boundary of the parent (root) segment. This page can't use tenant branding, because branding comes from the backend that just failed, so it uses neutral styling from `globals.css`. *Alternative:* `(shop)/error.tsx` alone. Rejected: it doesn't wrap `(shop)/layout.tsx`.
2. **`src/app/(shop)/error.tsx` handles page-level failures** (catalog, cart, orders). It renders inside the shop layout, so the header, channel switch and footer stay usable. The message is generic ("We couldn't load the products" on `/`, a general message elsewhere, chosen with `usePathname()`).
3. **No `global-error.tsx` for now.** The root layout does no I/O. *Alternative:* add it for completeness; deferred to avoid an untested file.
4. **Order 404 → `notFound()`.** In `orders/[id]/page.tsx`, catch `FetchError` with `status === 404` and call `notFound()`; rethrow everything else. Add `orders/[id]/not-found.tsx`. Because `orders/loading.tsx` streams, the HTTP status may remain 200. That's acceptable for a signed-in page, and Next adds `noindex`.
5. **Never display raw messages.** Show fixed copy, and show `error.digest` only as a small "Reference" code so server logs can be matched. Log with `console.error` in the boundary, as the Next docs show.
6. **Retry uses `retry()`**, which re-renders the boundary's children in a transition without a full reload.

## Cross-layer impact

| Layer | Change | Compatibility |
|---|---|---|
| Backend API | None. Relies on the existing 404 contract of `GET /store/marketplace/orders/:id`, now locked by a test | No caller affected |
| Storefront pages | New `error.tsx` (root and `(shop)`), `orders/[id]/not-found.tsx`; 404 mapping in the order page | Existing `data-testid` hooks unchanged |
| Data needs | None new | — |
| States | Loading: existing skeletons. Empty: existing messages. Error: new. Not found: new | — |
| Caching | Unchanged (`force-dynamic` shop layout, `no-store` fetches) | — |

Cart/checkout state, payment, data model and auth: not affected. The change only renders error UI around existing reads.

## Risks / Trade-offs

- [The root error page is unbranded] → acceptable: the brand is unavailable when the backend is down.
- [A misclassified 404 (e.g. a gateway returning 404) shows "not found" instead of "try again"] → only the order page maps 404, and only for `FetchError`.
- [HTTP 200 on the streamed not-found page] → documented above; no SEO impact on a private page.
- [Untested in CI] → there are no storefront tests; verification is typecheck, build and the manual checks in tasks.md.

## Migration Plan

Storefront-only deploy: rebuild with `npm run demo`. Rollback: delete the new files and revert the order page. No data migration.
