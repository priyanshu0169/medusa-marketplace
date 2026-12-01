# Proposal: Establish the test and release pipeline (Phase 7: production hardening)

> Status: **approved scope, revision 2** (Phase 7). Specs, design and tasks are written at the start of Phase 7.
> Earlier phases add their own tests: each change's `tasks.md` includes them, and Phase 0 adds the security regression suite.
> Deployment happens only when explicitly instructed (`docs/DEPLOYMENT_PLAN.md`).

## Why

By Phase 7 every feature has its own tests. What's missing is the system level:
- one command for all gates, and CI;
- a regression end-to-end suite separate from the screenshot demo;
- security and performance testing;
- logging and monitoring;
- a published API description, so that integrations, including the future RAG chatbot, can rely on the contracts.

## What Changes

- **Root `npm run check`:** typecheck and unit tests across backend, storefront, vendor portal and `packages/*`. ESLint + Prettier with a shared minimal config; formatting the existing code goes in a separate commit.
- **Component tests:** Vitest + Testing Library for components and forms.
- **Playwright regression suite** (`e2e/regression/`) on its own seeded database. The full journey:
  1. Register.
  2. Search.
  3. Add products from 3 vendors.
  4. Check out with COD and with Razorpay test mode.
  5. The order splits.
  6. Each vendor sees only its own suborder.
  7. Vendors fulfil and ship.
  8. The customer tracks the order.
  9. The customer requests a return.
  10. The admin refunds.
- **Negative suites:**
  - failed payment;
  - duplicate requests;
  - unauthorised access;
  - vendor isolation;
  - staff permission matrix;
  - product approval;
  - commission and payout reconciliation;
  - rate limits.
- **Security testing:** OWASP ASVS L1 checklist, `npm audit` review, CSP and security headers, a secrets scan, and trust-proxy verification for rate limits.
- **Performance:** a load test (k6 or autocannon) on catalog, search and checkout with p95 targets, plus index and query fixes.
- **Logging and monitoring:** structured JSON logs with request ids, error tracking hooks, health checks, alert definitions.
- **Integration readiness:**
  - An OpenAPI description of all custom routes, generated or hand-written and checked against the HTTP tests.
  - A contract test that fails when a documented response shape changes without a **BREAKING** note.
- **CI workflow definition** (GitHub Actions), committed only on approval.
- **Deployment dry run** on a Neon branch and a Render preview, **only when instructed**.

## Capabilities

### New Capabilities
- `quality-gates`: required checks, suites, CI, release checklist.
- `api-contracts`: the published OpenAPI description and contract tests.

### Modified Capabilities
- None.

## Impact

- **Actors / channels:** none at runtime.
- **All packages:** tests, lint configs, scripts, logging setup. Runtime changes are limited to logging, headers and performance fixes.
- **e2e:** split into `demo/` and `regression/`.
- **README and `openspec/config.yaml`:** quality gate commands, updated after approval.

## Dependencies

- All feature changes.

## Out of Scope

- Hosting CI runners.
- Paid security scanners.
- Production deployment.
- AI evaluation (the chatbot is deferred).
