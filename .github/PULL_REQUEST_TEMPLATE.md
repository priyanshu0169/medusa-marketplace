## Summary

<!-- What does this change do, and why? Link the OpenSpec change if there is one (openspec/changes/<name>). -->

## Changes

-

## Testing

<!-- Commands you ran and their results. -->

- [ ] `backend`: `npm run typecheck` and `npm run test:unit`
- [ ] `backend`: `npm run test:integration:http` (if routes, workflows or models changed)
- [ ] `storefront`: `npm run typecheck`, `npm test` and `npm run build`
- [ ] `e2e` (if user journeys changed)

## Screenshots

<!-- For UI changes: before and after. -->

## Checklist

- [ ] Behaviour changes that span backend and storefront, data models, API shapes, checkout, payments, routing,
      inventory or auth have an OpenSpec change
- [ ] Specs and docs are updated
- [ ] No secrets, credentials or personal data in the diff
- [ ] Shopper-facing responses still contain no commission, payout or fee data
