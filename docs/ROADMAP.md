# Roadmap

Each phase is delivered as one or more OpenSpec changes. Detailed scope, estimates and exit criteria are in
[FEATURE_ROADMAP.md](FEATURE_ROADMAP.md). Status reflects the code in this repository.

| Phase | Focus | OpenSpec change(s) | Status |
|---|---|---|---|
| Baseline | Multi-vendor order split, vendor portal, onboarding, buyer accounts, product pages, error handling | `add-product-detail-page`, `improve-storefront-error-handling` | Done, archived |
| 0 | Foundation and critical security fixes: payment verification, rate limits, buyer views without economics, Docker Compose, Redis modules | `harden-authentication-and-access-control`, `establish-nexamart-platform-foundation` | Done, archived |
| 1 | Marketplace foundation and catalog: India region, simulated GST, taxonomy, brands, attributes, moderation, vendor ownership and stock locations, business verification, COD, NexaMart seed | `build-marketplace-catalog` | Done, archived |
| 2 | Customer storefront: search, homepage, category and seller pages, reviews, wishlist, recently viewed, account and addresses, design system | `build-customer-storefront` | **In progress** |
| 3 | Checkout redesign, vendor fulfilment and shipping, returns and refunds, Razorpay, PayPal removal | `add-vendor-fulfilment-and-returns`, `rebuild-customer-storefront` (part 2) | Planned |
| 4 | Separate vendor portal app: team members, password reset, notifications, product image upload, business profile | `build-vendor-portal-app`, `expand-vendor-management` | Planned |
| 5 | Commission rules per category and vendor, simulated payout runs and statements | `add-commission-rules-and-payouts` | Planned |
| 6 | Admin operations dashboard: staff roles, audit log, customers, inventory, promotions, analytics | `build-admin-operations-dashboard`, `seed-nexamart-demo-data-and-analytics` | Planned |
| 7 | Production hardening: release pipeline, OpenAPI description, observability, backups, durable jobs | `establish-test-and-release-pipeline` | Planned |
| Later | RAG chatbot integration, connecting an existing separate implementation through the public APIs | `add-ai-assistant-rag` | Deferred |

Planned changes currently exist as `proposal.md` files. Their specs, design and tasks are written when each phase
starts, so `openspec validate --all` reports them as having no deltas yet.

## Also under consideration

- Search relevance tuning, synonyms and a dedicated search engine if PostgreSQL search stops being enough.
- Order and vendor notifications by email (Mailpit is already in the local stack).
- Customer support tickets and content pages (policies, FAQs).
- Advanced analytics for vendors and admins.
