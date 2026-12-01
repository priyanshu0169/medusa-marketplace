# Database design: NexaMart

Date: 2026-11-05 · Status: **approved scope, revision 2.** The AI database is removed because the RAG chatbot is deferred. Field lists are for
review; exact types are settled per OpenSpec change.

> The entity diagram below was drafted with AI assistance. Review it carefully before relying on it.

---

## 1. Conventions

- **Native first:** products, variants, prices, categories, collections, customers, addresses, carts, orders, payments,
  fulfilments, returns, inventory, stock locations, promotions, tax regions, users and API keys stay in Medusa's own tables.
- **Custom modules:** each owns its tables and never imports another module. Cross-module relations use `defineLink`, or a
  text id where a link isn't queryable. A text id is documented with its referenced entity.
- **Money:**
  - `bigNumber` columns (Medusa stores the value + `raw_*` precision JSON).
  - Major units in INR (₹499.00 is stored as `499`), per Medusa v2's convention.
  - All allocation math converts to integer paise, then back.
  - Rates are integer **basis points** (`1250` = 12.5%).
- **Ids:** Medusa prefixed ids (`ven_…`, `vso_…`, `cml_…`, `led_…`). Timestamps, `deleted_at` (soft delete) and `metadata` (JSON) come with every model.
- **Append-only tables:** `ledger_entry`, `commission_line`, `vendor_suborder_event`, `audit_event`, `analytics_event`. Corrections are new rows.
- **Migrations:** `npx medusa db:generate <module>` → review for unexpected `DROP` statements → `npx medusa db:migrate`. Commit the migration and its snapshot.
- **No AI tables, vectors or extensions** are created in the current scope. §5 lists the data properties kept for a future integration.

---

## 2. Native Medusa entities used

| Area | Entities | NexaMart use |
|---|---|---|
| Product | product, product_variant, product_option(+value), product_category, product_collection, product_tag, product_type, product_image | Catalog; categories form the 40+ node tree; status `draft/proposed/published/rejected` mirrors approval |
| Pricing | price_set, price, price_list, price_preference | INR, tax-inclusive; sale prices via price lists |
| Promotion | promotion, campaign, application_method, promotion_rule | Coupons, campaigns; vendor-funded promotions tagged in `metadata.funded_by` |
| Cart / Order | cart, line_item, order, order_item, order_change, return, return_item, claim, exchange, order_transaction | Parent order; returns and refunds |
| Payment | payment_collection, payment_session, payment, capture, refund | COD, Razorpay, invoice |
| Fulfillment | fulfillment_set, service_zone, geo_zone, shipping_option, shipping_profile, fulfillment, fulfillment_item, fulfillment_label | Per-vendor fulfilments and tracking |
| Inventory | inventory_item, inventory_level, reservation_item, stock_location | One stock location per vendor |
| Customer / Auth | customer, customer_address, customer_group, auth_identity, provider_identity | Buyers, vendor members, staff |
| Region / Tax / Sales channel | region (India, INR), tax_region, tax_rate, sales_channel, api_key | Market and channels |
| Notification / File | notification, file | Email log, images, documents |

---

## 3. Custom entities

### 3.1 `marketplace` module (extended)

| Entity | Key fields | Constraints / notes |
|---|---|---|
| **vendor** (existing + new fields) | code, name, status `pending/approved/active/rejected/suspended`, legal_name, display_name, slug, description, logo_file_id, banner_file_id, gstin, pan, business_type, support_email, support_phone, pickup_address (json), pickup_pincode, state_code, adapter_type, integration_type, rating_avg, rating_count, approved_at, suspended_reason | unique(code), unique(slug), unique(gstin) where not null. `commission_rate` is deprecated in favour of `finance.commission_rule` |
| **vendor_member** (new) | vendor_id, auth_identity_id, email, name, role `owner/manager/staff`, status `invited/active/disabled`, invited_at, last_login_at | unique(vendor_id, email); at least one active owner per vendor (workflow rule) |
| **vendor_document** (new) | vendor_id, type `gst_certificate/pan/cancelled_cheque/address_proof/other`, file_id, status `submitted/verified/rejected`, reviewed_by, review_note | Files are private; downloaded only through signed admin/vendor routes |
| **vendor_offer** (existing) | vendor_id, vendor_sku, active, ~~reference_price~~ (kept nullable for history) | Link 1:1 to product_variant; unique(vendor_id, vendor_sku) |
| **marketplace_order** (existing) | order_id, display_id, customer_id, channel, currency_code, buyer_total, commission_total, vendor_net_total, routing_status | unique(order_id); **new link** to order |
| **vendor_suborder** (extended) | order_id, vendor_id, reference, idempotency_key, status (see state machine), subtotal, discount_total, tax_total, shipping_total, total, commission_total, vendor_net, accepted_at, shipped_at, delivered_at, completed_at, sla_due_at, cancel_reason, fulfillment_ids (json), tracking (json) | unique(order_id, vendor_id), unique(idempotency_key); index(vendor_id, status, created_at) |
| **vendor_suborder_item** (extended) | suborder_id, line_item_id, product_title, variant_title, variant_id, vendor_offer_id, vendor_sku, quantity, unit_price, discount_amount, tax_amount, line_total, hsn_code, gst_rate_bps, returned_quantity | Snapshot at checkout |
| **vendor_suborder_event** (new) | suborder_id, from_status, to_status, actor_type, actor_id, reason, payload (json) | Append-only; drives order tracking timeline |
| **vendor_submission** (existing) | as today | Adapter audit |
| **tenant_config** (existing) | as today, rebranded NexaMart | |

**Links:** vendor ↔ stock_location (1:1), vendor ↔ product (1:n, ownership), vendor_offer ↔ product_variant (1:1), marketplace_order ↔ order (1:1).

**Suborder statuses:** `pending`, `accepted`, `processing`, `shipped`, `delivered`, `completed`, `rejected`, `cancelled`, `return_requested`,
`partially_returned`, `returned`, `needs_review`. Allowed transitions live in a pure function with unit tests.

### 3.2 `catalog-ext` module (new)

| Entity | Key fields | Notes |
|---|---|---|
| **brand** | name, slug, logo_file_id, description, is_featured | unique(slug); link brand ↔ product (1:n) |
| **attribute_definition** | category_id, key, label, type `text/number/boolean/enum`, unit, options (json), is_filterable, is_required, sort | unique(category_id, key) |
| **product_attribute_value** | product_id, attribute_id, value_text, value_number, value_boolean | unique(product_id, attribute_id); index(attribute_id, value_number) |
| **product_moderation** | product_id, vendor_id, status `draft/pending/approved/rejected/changes_requested`, submitted_at, reviewed_by, reason, revision | Latest row per product = current state; Medusa product.status mirrors it (`proposed` while pending) |
| **category_meta** | category_id, hsn_code, gst_rate_bps, icon, banner_file_id, is_featured | Link to product_category |

### 3.3 `finance` module (new)

| Entity | Key fields | Notes |
|---|---|---|
| **commission_rule** | scope `global/category/vendor/vendor_category`, vendor_id?, category_id?, percent_bps, fixed_amount, currency_code, valid_from, valid_to, version, created_by, is_active | No in-place edits: a change closes the old row (`valid_to`) and inserts a new version |
| **commission_line** | suborder_item_id, order_id, vendor_id, rule_id, rule_version, base_amount, percent_bps, fixed_amount, commission_amount, gst_on_commission, reason `checkout/refund/adjustment` | Append-only; reversal = negative line |
| **ledger_entry** | vendor_id, type `sale_credit/commission_debit/tcs_debit/tds_debit/refund_debit/adjustment/payout_debit/payout_reversal`, amount (signed), currency_code, suborder_id?, payout_id?, status `held/available/settled`, available_at, idempotency_key | unique(idempotency_key); index(vendor_id, status, available_at) |
| **payout** | vendor_id, period_start, period_end, amount, currency_code, status `pending/on_hold/processing/paid/failed/cancelled`, method `simulated_bank`, reference (simulated UTR), failure_reason, processed_at | unique(vendor_id, period_start, period_end) |
| **payout_item** | payout_id, ledger_entry_id, amount | unique(ledger_entry_id) |

**Reconciliation invariant**, unit- and integration-tested:
for each suborder item, `line_total = vendor_credit + commission + gst_on_commission + tcs + tds`.

Example: an item at ₹1,180.00 incl. 18% GST, with a 10% + ₹10 commission (simulated):
- commission = ₹118.00 + ₹10.00 = ₹128.00
- GST on commission (18%) = ₹23.04
- TCS 0.5% on the net taxable value: ₹1,000.00 × 0.5% = ₹5.00
- TDS 0.1% on the gross amount: ₹1,180.00 × 0.1% = ₹1.18
- vendor credit = 1,180.00 − 128.00 − 23.04 − 5.00 − 1.18 = **₹1,022.78**

All amounts are computed in paise. The rounding rule is half-up per line, and any residual paise goes to the vendor credit line.

### 3.4 `engagement` module (new)

| Entity | Key fields | Notes |
|---|---|---|
| **review** | product_id, vendor_id, customer_id, order_id, rating (1–5), title, body, status `pending/approved/rejected`, is_verified_purchase, helpful_count, vendor_reply, moderated_by | unique(customer_id, product_id, order_id); check rating 1–5 |
| **review_media** | review_id, file_id | |
| **question** / **answer** | product_id, customer_id, body, status; answer: question_id, author_type `vendor/staff/customer`, author_id, body, status | Moderated |
| **wishlist_item** | customer_id, product_id, variant_id? | unique(customer_id, product_id, variant_id) |
| **recently_viewed** | customer_id, product_id, viewed_at | Keep the last 30 per customer; anonymous users keep it in a cookie |
| **newsletter_subscriber** | email, status `pending/confirmed/unsubscribed`, token | unique(email); double opt-in via Mailpit locally |

### 3.5 `support` module (new)

| Entity | Key fields |
|---|---|
| **ticket** | number, requester_type `customer/vendor`, requester_id, order_id?, suborder_id?, vendor_id?, subject, category, priority, status `open/pending/resolved/closed`, assignee_user_id, sla_due_at |
| **ticket_message** | ticket_id, author_type, author_id, body, attachments (json), is_internal |

### 3.6 `platform` module (new)

| Entity | Key fields | Notes |
|---|---|---|
| **staff_role_assignment** | user_id, role | unique(user_id, role) |
| **audit_event** | actor_type, actor_id, action, entity_type, entity_id, request_id, ip, summary, diff (json) | Append-only; index(entity_type, entity_id), index(created_at) |
| **in_app_notification** | recipient_type, recipient_id, kind, title, body, link, read_at | index(recipient_type, recipient_id, read_at) |
| **platform_setting** | key, value (json), updated_by | unique(key) |
| **content_page** | slug, type `policy/faq/help`, audience `public/vendor/staff`, title, body_markdown, status `draft/published`, version, published_at, updated_by | unique(slug); policies and FAQs for the storefront and vendor help, served by API (Phase 2); also the future chatbot's knowledge source |
| **analytics_event** | session_id, customer_id?, type `page_view/product_view/add_to_cart/checkout_start/order_placed/search`, path, product_id?, vendor_id?, properties (json) | First-party; feeds conversion rate |
| **daily_metric** | date, scope `platform/vendor`, vendor_id?, gmv, net_revenue, orders, units, aov, sessions, conversions, refunds | Rebuilt nightly and on demand; unique(date, scope, vendor_id) |

### 3.7 `serviceability` module (new)

| Entity | Key fields |
|---|---|
| **pincode** | pincode, city, district, state_code, zone, is_serviceable, cod_allowed, delivery_days_min, delivery_days_max |

The ~200 seeded pincodes are fictional but well-formed and spread across real Indian states.

---

## 4. Relationships (summary)

```
customer 1─n order (native) 1─1 marketplace_order 1─n vendor_suborder n─1 vendor 1─1 stock_location
                                                     │ 1─n vendor_suborder_item 1─n commission_line
                                                     │ 1─n vendor_suborder_event
vendor 1─n vendor_member (auth_identity)    vendor 1─n vendor_document    vendor 1─n product (link)
product 1─n product_variant 1─1 vendor_offer      product n─1 brand      product n─m product_category 1─n attribute_definition
product 1─n product_attribute_value            product 1─n product_moderation
vendor 1─n ledger_entry n─1 payout 1─n payout_item      commission_rule (global|category|vendor|vendor+category)
product 1─n review n─1 customer     product 1─n question 1─n answer     customer 1─n wishlist_item
ticket n─1 (customer|vendor), ticket 1─n ticket_message
```

---

## 5. Future AI integration: data properties to keep (no AI tables now)

The RAG chatbot is deferred ([RAG_ARCHITECTURE.md](RAG_ARCHITECTURE.md)). The current schema creates **no** vector columns, AI tables or
`vector` extension. To keep a later integration cheap, every phase keeps these properties:

| Property | Where | Why it matters later |
|---|---|---|
| Stable ids plus public handles or slugs | product (handle), vendor (slug), content_page (slug), order (display_id) | Answers can cite and link entities |
| `updated_at` on every entity, `version` on content_page | all models (Medusa default), content_page | Incremental re-indexing |
| Named change events with ids only (no PII) | product, moderation, vendor, content, suborder workflows | An indexer subscribes instead of polling |
| Visibility encoded in data | product status + sales channel; content_page.audience; vendor status | The chatbot's index can respect the same visibility |
| Live data stays transactional | inventory, prices, orders, ledger, payouts | Read through APIs at question time, never copied into an index |

If the integration later needs pgvector, it gets its own database (for example `nexamart_ai`) on the same server. That keeps vector tables
out of Medusa's migration snapshots. Locally this is an image switch to `pgvector/pgvector:pg17`; on Neon, `CREATE EXTENSION vector`.

---

## 6. Seed data plan (target volumes)

| Data | Volume | Rules |
|---|---|---|
| Vendors | 15 | 9 active, 2 pending, 1 approved but not active yet, 1 rejected, 2 suspended; each with a stock location, members and documents |
| Categories | 40+ (3 levels) | HSN code and GST slab per category |
| Brands | 60 | |
| Products | 250+ | Statuses: 10 draft, 15 pending, 8 rejected, the rest published. 1–6 variants each. Low and zero stock on ~10% |
| Inventory levels | 600+ | One per variant at the vendor's location |
| Customers | 500 | Indian names, addresses across 20 states, +91 phone formats; `@example.in` emails |
| Orders | 1,200+ | Spread over 180 days. States: pending, confirmed, processing, shipped, delivered, cancelled, return_requested, refund_pending, refunded, payment_failed |
| Reviews | 100+ | Verified purchases only; 10% pending moderation |
| Promotions | 100+ | Codes, % and fixed amount, campaigns, expired ones |
| Returns | 50+ | |
| Payouts | 100+ | paid, pending, failed |
| Support tickets | 100+ | With messages |

The generator is seeded (Faker `seed(42)`), so reruns create identical data. Each record carries `metadata.seed_key`, and the seeder
**upserts by seed key**, so reruns add nothing new. Order history uses real workflows (cart → complete), followed by a controlled
backdating step for `created_at` on order and suborder rows. That step is the only direct SQL in the seeder, and it is documented as demo-only.
