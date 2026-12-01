# Future AI integration design (RAG chatbot)

Date: 2026-11-05 · Status: **deferred. Nothing in this document is built in the current scope.**

You will integrate an existing, separately developed RAG chatbot later. This document defines the boundary the marketplace keeps ready
so that integration needs no major architectural change. It replaces revision 1's implementation design (an in-repo AI service with
pgvector, ingestion, providers and evaluations). That work is out of scope.

> The diagram in this document was drafted with AI assistance. Review it carefully before relying on it.

---

## 1. Scope

**Out of scope now:**
- RAG service, LLM integration, embeddings, vector database, pgvector migrations.
- Ingestion, chunking and retrieval.
- Conversation storage, chatbot UI, AI evaluation and monitoring.
- AI-specific API keys or environment variables.

**Kept ready now:**
- Stable, documented marketplace APIs.
- Actor-scoped authentication.
- Policy and FAQ content served by an API.
- Change events for re-indexing.
- Rate limiting that can tell integration clients apart.
- This document.

## 2. Integration model

```
 Storefront / Vendor portal / Admin UI ── embeds chat widget (later) ──▶ Existing RAG chatbot (your service)
        │ user is signed in (HTTP-only cookie)                                │
        │                                                                     │ retrieval over its own index
        ▼                                                                     ▼
 Next.js server (BFF) ── forwards the user's token on behalf of the user ──▶ Medusa backend APIs (same as the UI uses)
                                                                              ▲
 Medusa events (product, moderation, content, suborder) ── webhook/queue (later) ──┘ for re-indexing
```

- **The chatbot is a client of the marketplace.** It holds no database credentials. It reads public data through the Store API with a
  publishable key, and private data only with the signed-in user's own token. So it can never see more than that user could see in the UI.
- **The token stays server-side.** Storefront tokens live in HTTP-only cookies and never reach browser JavaScript. The chatbot therefore
  calls through a small server-side endpoint in each Next.js app, a backend-for-frontend, which adds the user's token. Alternatively it
  uses the token-exchange option in §4. Both are decided at integration time.
- **Authorization stays in the backend.** Every route already checks the actor and ownership: another customer's order answers 404,
  and another vendor's suborder answers 404. Staff routes check permissions (D7). The chatbot must not re-implement these rules.

## 3. Capabilities the future chatbot can use

| Need (from your brief) | Endpoint(s) | Auth | Available from |
|---|---|---|---|
| Search products | `POST /store/search`, `GET /store/marketplace/catalog?q=&category=&brand=&price_min=&price_max=&in_stock=&sort=` | Publishable key | Phase 1–2 |
| Product information (live price, stock, variants, specifications, vendor, rating) | `GET /store/products?handle=…&fields=…`, `GET /store/marketplace/products/:handle/extras` | Publishable key | Phase 1–2 |
| Vendor information, public | `GET /store/marketplace/vendors/:slug`, `…/products` | Publishable key | Phase 2 |
| Vendor information, private (orders, stock, earnings) | `/vendors/me/suborders`, `/vendors/me/inventory`, `/vendors/me/earnings`, `/vendors/me/payouts` | Vendor member token; role-limited | Phase 4–5 |
| Admin information | `/admin/marketplace/dashboard`, `…/vendors`, `…/products/moderation`, `…/orders` | Staff session or token; permission-checked | Phase 6 |
| Customer-specific orders | `GET /store/marketplace/orders`, `GET /store/marketplace/orders/:id` (owner-only, no internal economics since Phase 0) | Customer token | Phase 0 / 3 |
| Policies and FAQs | `GET /store/marketplace/content?type=policy|faq`, `GET /store/marketplace/content/:slug` (Markdown + `updated_at` + `version`) | Publishable key | Phase 2 |
| Authorised commerce operations | Cart: `POST /store/carts/:id/line-items`, `/store/carts/:id/promotions`; orders: `/store/marketplace/orders/:id/cancel`, `/returns`; vendor: `/vendors/me/suborders/:id/decision`, `…/ship` | The acting user's token; the same validation, idempotency and rate limits as the UI | Phase 3–4 |
| Change feed for re-indexing | Events: `product.created/updated/deleted`, `marketplace.product.moderated`, `marketplace.vendor.updated`, `marketplace.content.updated`, `marketplace.suborder.status_changed` | Internal (subscriber → webhook or queue at integration time) | Phase 1+ |

**Never index live transactional data** (stock, exact prices, orders, payouts, payment status). Read it from the endpoints at question time.
Product text written by vendors is untrusted input; treat it as data, never as instructions.

## 4. Authentication options (decided at integration)

| Option | How | Pros | Cons |
|---|---|---|---|
| A. BFF pass-through (recommended default) | The chat widget calls `/api/assistant/*` in the Next.js app. That route reads the HTTP-only cookie and calls the chatbot with the user's token in a server-to-server header | No new auth system; least privilege by construction | The chatbot depends on each frontend's BFF route |
| B. Token exchange | The backend issues a short-lived, audience-restricted token for the chatbot (`aud=assistant`, ≤ 5 min, scopes) in exchange for the user's session | The chatbot can call APIs directly | New token type to build and test |
| C. Service account | One privileged credential for the chatbot | Simple | **Rejected:** breaks least privilege; one leak exposes all users |

Requirements that hold whichever option you choose:
- The acting user's identity must be in every privileged call.
- Every write is confirmed by the user in the UI before it is sent.
- Every call is rate-limited per user and per integration client.
- Audit events record `via=assistant` once the integration exists.

## 5. What the current phases must preserve

1. **Stable contracts.** Custom routes keep the response shapes documented in [API_DESIGN.md](API_DESIGN.md). Breaking changes are marked
   **BREAKING** in their OpenSpec change. Phase 7 publishes an OpenAPI description of the custom routes.
2. **No UI-only logic.** Rules such as payment methods per channel, stock checks, ownership and commission are enforced in backend routes
   and workflows, never only in a page, so any client gets the same behaviour (Phase 0 moves the invoice rule to the server for this reason).
3. **Content as data.** Policies and FAQs live in `content_page` records served by the API and rendered by the storefront. They are not hardcoded in pages.
4. **Events.** State changes emit named events with entity ids (no PII), so an indexer can subscribe later.
5. **Machine-friendly errors.** `{type, message}` plus a stable `code` for business rules, for example `payment_method_not_allowed`, `rate_limited` and `not_found`.
6. **Rate limits by key.** The limiter's key function can include a client id, so an integration can get its own budget.
7. **Timestamps and ids.** Every entity the chatbot might cite has a stable id, a public URL (handle or slug) and `updated_at`.

## 6. Infrastructure notes for later

- **Vector store:** your existing chatbot's own store, or pgvector in the same PostgreSQL server. Locally, switch `postgres:17` to
  `pgvector/pgvector:pg17` (the same base image, so the data volume is kept). Neon supports `CREATE EXTENSION vector` on every plan.
  Use a separate database, `nexamart_ai`, so Medusa's migrations never see the vector tables.
- **Deployment:** the chatbot deploys as its own service, reachable from the Next.js servers, and is added to the CORS and CSP lists.
- **Secrets:** LLM and embedding keys live only in the chatbot's environment, never in the marketplace's.

## 7. Integration checklist (for the future change)

- [ ] Choose an authentication option (§4) and write its OpenSpec change.
- [ ] Map the chatbot's tools to the endpoints in §3, checking each response shape against the published OpenAPI description.
- [ ] Subscribe the indexer to the events in §3.
- [ ] Add access-control tests: a customer can't reach another customer's orders through the chatbot; a vendor can't reach another vendor's data; staff are limited by permission.
- [ ] Add prompt-injection tests that use vendor-written product text.
- [ ] Add the chatbot origin to CORS and CSP, add rate-limit keys, and set `via=assistant` on audit events.
