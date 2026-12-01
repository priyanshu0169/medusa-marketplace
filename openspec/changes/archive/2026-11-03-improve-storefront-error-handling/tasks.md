# Tasks

## 1. Backend contract

- [x] 1.1 [backend] In `backend/integration-tests/http/marketplace-checkout.spec.ts`, assert that `GET /store/marketplace/orders/order_doesnotexist` with a valid customer token returns 404; verify with `npm run test:integration:http` (postgres running)

## 2. Storefront error boundaries

- [x] 2.1 [storefront] Add `src/app/error.tsx` (Client Component; props `error`, `retry`) showing "We can't reach the store right now", a "Try again" button calling `retry()`, and `error.digest` as a reference; verify `npm run typecheck` passes
- [x] 2.2 [storefront] Add `src/app/(shop)/error.tsx` rendering inside the shop layout, with "We couldn't load the products" on `/` and a general message on other paths, plus "Try again"; verify `npm run typecheck` passes
- [x] 2.3 [storefront] Add shared error-state styles to `src/app/globals.css`, reusing the existing `.empty-state` look; verify on `/` in `npm run dev` by toggling the `(shop)` error boundary with React DevTools (the method the Next.js error.md doc names): the header stays visible, the message and "Try again" show, and the layout works at phone width

## 3. Order not-found

- [x] 3.1 [storefront] In `src/app/(shop)/orders/[id]/page.tsx`, catch `FetchError` (from `@medusajs/js-sdk`) with status 404 and call `notFound()`; rethrow other errors; verify `npm run typecheck` passes
- [x] 3.2 [storefront] Add `src/app/(shop)/orders/[id]/not-found.tsx` with "We couldn't find that order" and a link to `/orders`; verify manually: signed in as a demo buyer, `http://localhost:8000/orders/order_doesnotexist` shows that page

## 4. Integration checks

- [x] 4.1 [storefront] Run `npm run build` and verify it succeeds
- [x] 4.2 [storefront] Manual: with the storefront running (`npm run demo`), stop the backend, open `http://localhost:8000/` and verify the app-level error page shows with no backend URL; start the backend, press "Try again" and verify the catalog renders
- [x] 4.3 [storefront] Manual: signed in as buyer 2, open an order URL of buyer 1 and verify the not-found page matches the one for a nonexistent id
- [x] 4.4 [docs] Add one line to README.md section 5 "Shopper experience" describing the error and not-found pages; verify the README renders correctly

## Workflow follow-up

- Run `/opsx:verify improve-storefront-error-handling` and resolve any CRITICAL issues.
- Archive with `/opsx:archive improve-storefront-error-handling`, then run `openspec validate --specs --strict`.
- Remove the resolved "no page-level error state" lines from the Known Gaps of `storefront-channels`, `catalog` and `buyer-orders`.
