# D11 search spike: PostgreSQL product search

Date: 2026-11-17. Decision D11 (approved): use PostgreSQL first, validated by a Phase 2 spike, with Meilisearch as the
fallback. This records the spike and its outcome.

## Setup

- A copy of the development data (NexaMart full seed plus the legacy fixture), restored from a backup into a scratch
  database on the Compose PostgreSQL 17.6. Nothing ran against the development database.
- A denormalised read model `product_search`, one row per published product, built by one SQL statement from Medusa's
  tables:
  - title, description, brand, vendor;
  - the category path (ids and names, ancestors included);
  - attributes as JSON;
  - minimum and maximum INR price, available stock, sales channels;
  - a weighted `tsvector`: title A, brand and categories B, attributes and vendor C, description D. The `english`
    configuration is used, after `unaccent`.
- Indexes: GIN on the document, a trigram GIN on the title, GIN on category and channel arrays, B-tree on price.
- A scale copy at 100 times the size (17,200 rows).

## Criteria and results

| Criterion | Approach | Result |
|---|---|---|
| Relevance | `websearch_to_tsquery` with `ts_rank_cd` over the weighted document | Correct top results; plurals match through stemming ("speakers" → speaker) |
| Typo tolerance | Correct each query word against a vocabulary of catalog words. The vocabulary (413 words) comes from titles, brands, categories, vendors and attribute values. A word that isn't in the vocabulary is replaced by the closest word with trigram similarity above 0.2 or edit distance ≤ 2 (`pg_trgm`, `fuzzystrmatch`) | kurtha → kurta, speker → speakers, coker → cooker, basmathi → basmati, sareee → saree, leptop → laptops, sheos → shoes |
| Strict vs loose | Search for all words first; if that finds nothing, search for any of them, ranked | "cotton kurta" finds kurtas instead of nothing |
| Filters | Category (ancestors included), brand, vendor, price range, availability, channel | Exact; the category filter uses the array index |
| Facets | `GROUP BY` over the filtered hits per facet (brand, vendor, category, price band, availability) | Counts correct |
| Sorting and pagination | Relevance, price, newest, rating, popularity; `LIMIT/OFFSET` with a stable tie-break | Correct |
| Latency (17,200 rows) | Full-text count, ranked page, typo page, facet, filtered deep page (offset 240), category count | 1.3, 1.3, 2.1, 1.5, 5.0 and 12 ms |

Typeahead suggestions come from the same vocabulary (prefix match) and titles (`ILIKE`, trigram-indexed).

## Decision

**PostgreSQL search is adopted for Phase 2.** Meilisearch stays the documented fallback. Revisit it when the catalog
passes about 100,000 products, or when synonyms, multilingual stemming (Hindi and other scripts) or merchandising
rules are needed.

Alternatives considered:

- **Store API `q`:** Medusa's case-insensitive substring match on titles. It has no facets, typo tolerance or relevance.
- **Medusa Index module:** experimental in 2.22, with no full-text search or facets.

## Consequences

- A `search` module owns the read model and the vocabulary through hand-written SQL migrations, which enable `pg_trgm`,
  `unaccent` and `fuzzystrmatch`. All three are trusted extensions, available in the project PostgreSQL, the Compose
  image and Neon.
- The read model is built from Medusa's tables in SQL. A Medusa upgrade that renames those tables breaks the indexer.
  HTTP tests cover it.
- The read model is kept fresh three ways: by event subscribers (products, variants, orders, reviews, vendor status),
  by a scheduled full rebuild as a safety net, and by `npm run search:reindex`.
- Listing prices come from the read model, which holds the store currency's prices. If price lists or promotions are
  added (Phase 5), listing prices must also come from Medusa's pricing.
