# Proposal: Add the AI assistant (RAG): DEFERRED

> **Status: deferred by decision on 2026-11-05. Do not implement.**
> You will integrate an existing, separately developed RAG chatbot later. This change stays open only as a marker. When the integration
> starts, it will be re-proposed as `integrate-external-rag-chatbot` against the boundary in `docs/RAG_ARCHITECTURE.md`, and this change
> will be closed without archiving specs.

## Why

The marketplace must not block a later chatbot integration, but building an AI service, vector store and chat UI now would duplicate work
you already have.

## What Changes

Nothing is implemented under this change. The integration readiness work lives in the marketplace changes that need it anyway:

| Readiness item | Delivered by |
|---|---|
| Business rules enforced in the backend, not only pages; stable error codes | `harden-authentication-and-access-control` (Phase 0) |
| Customer order views without internal economics | `harden-authentication-and-access-control` (Phase 0) |
| Rate limiter with keys that can include a client id | `harden-authentication-and-access-control` (Phase 0) |
| Catalog search and product detail APIs; named product and moderation events | `build-marketplace-catalog` (Phase 1) |
| Policies and FAQs as `content_page` records served by API | `rebuild-customer-storefront` (Phase 2) |
| Vendor-scoped and staff-scoped APIs | `build-vendor-portal-app`, `build-admin-operations-dashboard` |
| OpenAPI description of the custom routes; integration-readiness checks | `establish-test-and-release-pipeline` (Phase 7) |

## Capabilities

### New Capabilities
- None until the integration is re-proposed.

### Modified Capabilities
- None.

## Impact

- No code, schema, dependency, environment variable or infrastructure changes.
- `docs/RAG_ARCHITECTURE.md` is the integration design.

## Out of Scope

Everything listed as deferred:
- AI service, LLM integration, embeddings, vector database and pgvector;
- ingestion, chunking and retrieval;
- conversation storage, chatbot UI, AI evaluation and monitoring.
