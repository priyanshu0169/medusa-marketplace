# Feature roadmap: NexaMart

Date: 2026-11-05 · Status: **approved scope (revision 2)**. The RAG chatbot is deferred; see [RAG_ARCHITECTURE.md](RAG_ARCHITECTURE.md).
Each phase maps to OpenSpec changes in `openspec/changes/`. No phase starts before the previous phase's quality gates pass, and nothing is
marked complete without tests.

---

## 1. Gap analysis: Medusa vs custom

| Feature | Medusa provides | Custom work | Phase |
|---|---|---|---|
| Payment hardening, server-side payment rules, rate limiting | Payment module; no rate limiter | Provider verification, payment-method rules, Redis rate limiter, demo mode | 0 |
| Local infrastructure | Redis modules | Docker Compose, configuration by environment | 0 |
| Products, variants, categories, images | ✅ native | Brands, attributes, moderation workflow, generated images | 1 |
| INR pricing, tax-inclusive prices | ✅ native | — | 1 |
| GST | Tax module + provider interface | Simulated GST provider | 1 |
| Vendor inventory | Stock locations, inventory | One location per vendor, low-stock rule | 1 |
| Search | Search module (PostgreSQL provider) | Index definitions, facets, suggestions | 2 |
| Reviews, wishlist, recently viewed | ❌ | `engagement` module | 2 |
| Policies and FAQs | ❌ | `content_page` + API + pages (also the future chatbot's knowledge source) | 2 |
| Customer accounts, addresses, password reset | ✅ native | Pages, email templates, SMTP notification provider | 2 |
| Coupons | ✅ native | Cart UI | 2–3 |
| Checkout, COD, Razorpay | Cart, Payment module | Two providers, payment rules, idempotency | 3 |
| Order splitting, fulfilment, shipping, returns, refunds | ✅ native workflows | Suborder state machine, vendor-scoped wrappers, tracking (**D1 proof first**) | 3 |
| Vendor portal | — | Separate app, members, dashboard, fulfilment UI | 4 |
| Commission, ledger, payouts | ❌ | `finance` module | 5 |
| Admin dashboard, staff roles, audit logs, analytics | Admin extension points | UI routes, permission middleware, `platform` module | 6 |
| Hardening, CI, OpenAPI, monitoring | — | Test pipeline, docs, observability | 7 |
| RAG chatbot | — | **Deferred** (integration boundary only) | — |

---

## 2. Phases and revised estimates

Estimates are **person-weeks for one experienced full-stack developer working with AI assistance**, including tests and docs.
Every phase was re-estimated for revision 2, not only the AI phase.

| # | Phase | OpenSpec change(s) | Rev 1 | **Rev 2** | Why it changed |
|---|---|---|---|---|---|
| 0 | Foundation and critical security fixes | `harden-authentication-and-access-control`, `establish-nexamart-platform-foundation` | 2–3 | **1.5–2.5** | Design system and workspaces move to Phases 2 and 4; the security review and regression tests are added |
| 1 | Marketplace foundation and catalog | `build-marketplace-catalog`, `expand-vendor-management` (part 1), `seed-nexamart-demo-data-and-analytics` (part 1) | 3–4 | **3.5–4.5** | USD retirement script, markup removal on the catalog side (D2) |
| 2 | Customer storefront | `rebuild-customer-storefront` (part 1) | 3–4 | **4–5** | Now also covers the design system setup, cart, wishlist, customer account, content pages and password reset |
| 3 | Checkout and orders | `add-vendor-fulfilment-and-returns`, `rebuild-customer-storefront` (part 2) | 4–5 | **4.5–5.5** (+2–4 contingency) | D1 technical proof as step 1; COD + Razorpay; PayPal removal. Contingency applies if the proof forces separate vendor orders |
| 4 | Vendor portal | `build-vendor-portal-app`, `expand-vendor-management` (part 2) | 3–4 | **3.5–4.5** | npm workspaces and the separate app on 8001 |
| 5 | Commission and payouts | `add-commission-rules-and-payouts` | 2–3 | **2–3** | Unchanged |
| 6 | Admin dashboard | `build-admin-operations-dashboard`, `seed-nexamart-demo-data-and-analytics` (part 2) | 3–4 | **3.5–4.5** | Staff roles (moved here from the security change), customer, inventory and promotions pages |
| 7 | Production hardening | `establish-test-and-release-pipeline` | 2–3 | **2.5–3.5** | Adds the OpenAPI description and the integration-readiness checks for the future chatbot |
| — | AI assistant | `add-ai-assistant-rag` (**deferred**) | 4–5 | **0** | Out of scope |
| | **Total** | | 26–35 | **25–33** (up to 37 with D1 contingency) | |

Complexity: S < 1 week, M 1–3, L 3–4, XL 4+.
Phase complexities: 0 M · 1 L · 2 L · 3 XL · 4 L · 5 M · 6 L · 7 M.

Removing the AI work saves 4–5 weeks. About 3 weeks of that is absorbed: scope moved into Phases 2, 3 and 6 by the revised brief, plus
the D1 proof, the USD retirement and the integration-readiness work.

---

## 3. Phase details and exit criteria

### Phase 0: Foundation and critical security fixes
Full scope is in [§5](#5-final-phase-0-scope).
- **Exit:**
  - S1–S5 are fixed, with regression tests that fail on the old code.
  - Existing unit, HTTP and typecheck gates pass.
  - `docker compose up` plus the documented commands run the PoC on the Compose PostgreSQL.
  - The embedded PostgreSQL still works as a fallback.
  - `docs/SECURITY_REVIEW.md` lists every finding with its status.

### Phase 1: Marketplace foundation and catalog
- India region (INR), tax-inclusive prices, simulated GST provider (unit-tested), category tree (40+) with HSN/GST metadata, brands, attributes.
- Product moderation workflow; vendor business profile; one stock location per vendor.
- **D2 (catalog side):** vendors set selling prices, replacing `reference_price` in forms and CSV.
- File module (local); generated images (D12).
- India seed, part 1: vendors, catalog, customers, pincodes.
- `retire-usd-demo` script.
- **Exit:**
  - INR prices with simulated GST in carts.
  - Moderation tests pass.
  - A seed rerun creates nothing new.
  - The USD data is unpublished and labelled retired.

### Phase 2: Customer storefront
- `packages/ui` (Tailwind + shadcn/ui) and npm workspaces.
- New layout, homepage, listing, search and filters (D11 spike first), product page extras.
- Vendor storefronts, wishlist, reviews, vendor-grouped cart with coupons.
- Customer account: profile, addresses, password reset through an SMTP notification provider to Mailpit, order history.
- Content pages (policies, FAQs).
- **Exit:**
  - Component and API tests pass.
  - The Playwright journeys browse → search → product → wishlist → cart and register → reset password → sign in pass.
  - Lighthouse accessibility is ≥ 90 on key pages.

### Phase 3: Checkout and orders
1. **D1 technical proof** (P1–P6 in [PROPOSED_ARCHITECTURE.md §4 D1](PROPOSED_ARCHITECTURE.md)). A written result goes into the change's `design.md`. If it fails, stop for your decision.
2. COD and Razorpay test-mode providers with server-side verification, plus webhooks.
3. Checkout with addresses and serviceability; idempotency.
4. PayPal removed from checkout.
5. Async routing on `order.placed`; the suborder state machine.
6. Shipping and tracking timeline; cancellation; returns and refunds.
- **Exit:**
  - The multi-vendor checkout passes with COD and with Razorpay test mode.
  - Failed-payment and double-submit tests pass.
  - A tampered Razorpay signature, amount or order id is refused.
  - Each state transition has a unit test.
  - Refund totals reconcile.

### Phase 4: Vendor portal
- `vendor-portal/` on 8001: registration, members and roles, dashboard, products with variants, images and attributes, inventory.
- Fulfilment and shipping, returns, reviews and Q&A answers, notifications.
- **Exit:**
  - The vendor isolation suite answers 404 for every `/vendors/me/*` route called with another vendor's ids.
  - The role matrix tests pass.

### Phase 5: Commission and payouts
- Commission rules (versioned, audited), commission lines, ledger, holds, simulated payout runs, reversals, statements and earnings.
- **D2 (money side):** removes the remaining markup code.
- **Exit:**
  - Property tests reconcile to the paisa.
  - Payout runs are idempotent.
  - Refund reversals pass.

### Phase 6: Admin dashboard
- Staff roles and default-deny middleware.
- Overview KPIs; management pages for vendors, product approvals, orders, customers, commissions, payouts, inventory, promotions and returns.
- Analytics events and rollups; audit log UI.
- India seed, part 2 (order history at scale).
- **Exit:**
  - Permission matrix tests pass.
  - Dashboard figures match SQL fixtures.
  - The seed is idempotent.

### Phase 7: Production hardening
- Root `npm run check`, component tests, a Playwright regression suite and CI definition.
- The full journey from the brief: register → search → multi-vendor checkout → split → vendors fulfil → track → return → refund.
- Security testing (OWASP ASVS L1 checklist), performance (load test with p95 targets), logging and monitoring.
- OpenAPI description of the custom routes, documentation, and a deployment dry run **only when instructed**.

---

## 4. Dependencies and risks

| Risk | Impact | Likelihood | Mitigation |
|---|---|---|---|
| D1 proof fails (partial fulfilment, returns or refunds per vendor on one order) | High | Medium | Proof is the first step of Phase 3; the separate-orders alternative is evaluated with trade-offs; +2–4 weeks contingency |
| Search module lacks the needed facets | Medium | Medium | Spike at the start of Phase 2; fallback to the Index module or Meilisearch |
| Medusa patch or minor upgrades change behaviour (BigNumber, Store API field allow-lists) | Medium | High | Pin exact versions; upgrade between phases with the full suite |
| npm workspaces conflict with the Medusa CLI or admin build | Medium | Medium | `backend/` stays outside the workspace |
| Razorpay test mode needs a merchant account | Medium | Medium | COD keeps checkout testable; provider unit tests use recorded fixtures |
| Rate limiting blocks tests or legitimate users behind a proxy | Medium | Medium | Configurable limits; key by IP + identifier; `trust proxy` documented for deployment |
| Removing the markup model breaks existing tests and demo flows | Medium | High | Dependencies listed (D2); removal done in Phases 1 and 5 with updated tests |
| Seed at 1,200 orders is slow | Low | High | Batch with progress; `--size small` for daily work |
| GST/TCS/TDS are legal matters | High (if real) | — | Labelled simulated everywhere |
| Scope size | High | High | Approve and verify phase by phase |

### Risks introduced by deferring the RAG chatbot

| Risk | Why | Mitigation in the current plan |
|---|---|---|
| APIs drift towards UI-specific shapes | Only the storefront consumes them | Contracts in API_DESIGN.md; **BREAKING** marking; OpenAPI in Phase 7; business rules enforced in the backend, not pages |
| No ready auth path for an external service | Customer tokens live in HTTP-only cookies; there is no token exchange | Integration options documented (BFF pass-through recommended, token exchange as a later change); no privileged service account |
| Policies and FAQs end up hardcoded in pages | Nothing would consume them otherwise | `content_page` model + API in Phase 2, used by the storefront itself |
| No change feed for re-indexing | Nothing would listen | Named marketplace events emitted from Phase 1; subscribe at integration time |
| Natural-language product search stays keyword-only until integration | Semantic search was part of the AI service | Keyword search with structured filters (price, category, attributes) covers budget and spec queries; the chatbot adds semantics later |
| Vector store choice is postponed | pgvector not installed | `postgres:17` → `pgvector/pgvector:pg17` is a drop-in image change; Neon supports pgvector |
| Your existing chatbot's assumptions (API style, auth, streaming) are unknown | It was built elsewhere | Integration checklist in RAG_ARCHITECTURE.md §7; validate against your chatbot before Phase 7 ends |
| Abuse at machine speed once integrated | Agents call APIs fast | Rate-limit keys can include a client id; writes require user confirmation |

---

## 5. Final Phase 0 scope

**Security fixes (change `harden-authentication-and-access-control`):**
1. **S1, PayPal payment bypass.** The provider refuses to authorise without server-side verification credentials. It always reads the PayPal order from PayPal's API and checks:
   - status `COMPLETED`, plus a completed capture;
   - amount and currency equal to the Medusa session;
   - `custom_id` equal to the cart id, which binds the capture to that cart and stops replay on another cart.
   Client-reported status and amount fields are ignored. The storefront offers PayPal only when the backend reports it as available.
2. **S2, invoice outside the business channel.** Payment methods are allowed per channel on the server (invoice: business only). A violation returns 400 with code `payment_method_not_allowed`. The Consumer channel no longer renders an invoice form when no other method is available.
3. **S3, internal economics in customer responses.** The buyer order view, checkout response and cart allocation no longer contain reference prices, commission rates, vendor payouts, marketplace fees or the reconciliation block. The admin view keeps them.
4. **S4, rate limiting.**
   - Sign-in, registration and password reset for customer, vendor and admin actors; customer creation; vendor registration; checkout.
   - Redis store when `REDIS_URL` is set, memory otherwise.
   - 429 with `Retry-After`.
   - Lockout after 10 failed sign-ins for one identifier in 15 minutes.
5. **S5, public demo credentials.**
   - Demo logins are listed in the storefront only when `DEMO_MODE=true` (server-side variable).
   - The seed uses the documented demo passwords only for local databases. For any other database it generates random passwords and prints them once.
   - README and DEPLOY-RENDER.md wording updated accordingly.

**Reviews:** authentication, authorization, vendor ownership and secrets management, recorded in `docs/SECURITY_REVIEW.md`.
Small ownership bugs are fixed with tests; larger ones are scheduled, named with their phase.

**Security regression tests:** a new HTTP suite (`security.spec.ts`) and unit tests for every fix, plus checks that protected routes reject unauthenticated calls.

**Infrastructure (change `establish-nexamart-platform-foundation`):**
- `infra/docker-compose.yml` with PostgreSQL 17 (5434), Redis 7 (6380) and Mailpit (1025/8025).
- Medusa Redis modules (event bus, workflow engine, locking, caching) and the Redis session store when `REDIS_URL` is set; unchanged in-memory behaviour otherwise.
- `backend/.env.template` and `storefront/.env.example` document every variable. The README describes the Compose and fallback paths.

**Not in Phase 0:** design system, workspaces, Medusa upgrade, staff roles (Phase 6), password reset (Phase 2), Razorpay/COD (Phase 3), D1 proof (Phase 3).
