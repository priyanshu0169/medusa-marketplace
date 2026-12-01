# Marketplace benchmark

Date: 2026-11-04. Research from official documentation, GitHub repositories and product pages. It defines *functional and
architectural* requirements for NexaMart and does not copy proprietary implementations. Claims that could only be sourced from
forums or third parties are marked **(unverified)**. Source URLs are listed in §9.

---

## 1. Platforms studied

### Medusa (the base we build on)
- No built-in marketplace. The official **marketplace recipe** is a custom `marketplace` module (Vendor, VendorAdmin), module links from
  vendor to product and order, a custom actor type `vendor`, and a custom complete-cart workflow.
  - That workflow completes the cart into a **parent order**, then creates **one native child order per vendor**
    (`createOrderWorkflow`, `metadata.parent_order_id`). It uses a lock, an idempotency check and compensation.
- Gotcha documented by Medusa: `createOrderWorkflow` does **not** create inventory reservations; fulfilling tracked items without one throws.
- Vendors are not meant to use the Admin API or Medusa Admin; the recipe recommends a **separate vendor dashboard** on vendor-scoped routes.
- Not covered by the recipe: commissions, payouts, reviews, returns per vendor.

### Mercur (open-source marketplace on Medusa, MIT core)
- v2.4.0 (2 Nov 2026) targets **Medusa 2.22.0**. A full rewrite (2.0) shipped in March 2026. One Node process serves `/admin`, `/vendor`, `/store`; PostgreSQL + Redis.
- **Sellers and teams:** members join stores with five roles. The roles are seller administration, inventory, orders, accounting and support, plus an owner. Role enforcement is left to the project.
- **Offer model:** an offer is a seller's listing of a master catalog variant. Price and stock follow the offer, and carts, commissions and payouts follow it too.
- **Product changes** are staged (`pending → confirmed/declined/canceled`) with operator revision requests.
- **Commission rules:** percentage or fixed, scoped by product, type, collection, category or seller. The most specific match wins.
  Commission lines are written at checkout and recalculated only on order edits, returns, claims and exchanges.
- **Order splitting:** `completeCartWithSplitOrdersWorkflow` creates one order per seller under an order group.
- **Payouts:** statuses are pending, on_hold, processing, paid, failed and aborted. A refund after payout creates a reversal, and retries are idempotent.
  The Stripe Connect integration uses separate charges and transfers and settles nightly. The platform is merchant of record.
- **Extras:** product and seller reviews, wishlist, team management, Algolia search, vendor notifications and vendor chat, shipped as copyable "blocks".

### Mirakl (enterprise SaaS)
- Seller onboarding through portal/API/CSV/EDI with built-in KYC and sanctions screening.
- **Product vs offer** separation; offers matched to products by EAN/UPC; separate price and stock imports.
- A **commercial order** splits into per-seller **logistic orders** with states such as `WAITING_ACCEPTANCE → WAITING_DEBIT → SHIPPING → SHIPPED → RECEIVED → CLOSED` (and `REFUSED`).
- "Pay on acceptance": capture after all sellers accept or refuse, within 7 days.
- Incidents on order lines, returns API (RMA, accept/refuse, close), refunds and cancellations.
- Commission by seller and category; invoices per billing cycle (default 10 days); payout calendars.
- Seller quality: scorecards, alerts, automated suspension.

### Sharetribe (Developer Platform)
- A **transaction process engine** expresses each process as a state machine with actors and timed transitions. Example: auto-cancel when the provider does not accept in time.
- **Commissions:** provider and/or customer commission, as a percentage, a minimum or a fixed amount.
  - Example: 10% + 12% on €100 means the customer pays €110 and the provider receives €88.
- Stripe Connect destination charges; payouts triggered by the process; full refunds only by default.
- Listing-centric (no product/offer split); blind two-way reviews.

### Shopify ecosystem
- Shopify is single-merchant. Marketplace apps (Webkul Multi Vendor, Shipturtle) layer vendor attribution, commission rules, payouts
  (Stripe, PayPal, Razorpay), vendor dashboards and shipping integrations on **one Shopify order with vendor-attributed lines**.
- Marketplace Kit (2021) let partners build marketplaces with per-merchant checkout; current maintenance status **(unverified)**.

### Amazon Marketplace
- One product page (ASIN) carries many sellers' offers; the **Featured Offer (Buy Box)** is chosen on price, delivery speed, stock and seller performance.
- **Seller performance targets:** Order Defect Rate < 1%, late shipment rate < 4%, pre-fulfilment cancellation < 2.5%, on-time delivery > 90% (Amazon forum post; official page requires login).
- **A-to-z Guarantee:** sellers get 5 business days to respond to a claim.
- **Settlement:** funds become available 7 days after delivery under the delivery-date-based reserve (DD+7).
- **Category gating, FBA vs FBM** fulfilment, and product reviews kept separate from seller feedback.

### Other open-source options (brief)
- **Spree:** marketplace features listed under Enterprise; open-source status conflicting **(unverified)**.
- **Saleor:** no vendor entity; its recipe models vendors with attributes.
- **Bagisto / Magento (Webkul):** paid seller modules.
- **Sylius (BitBag OpenMarketplace):** frozen.

### AI in marketplaces
- **Amazon:** Rufus, renamed "Alexa for Shopping" in May 2026, does product Q&A and comparison, order help and reordering. Seller Assistant is agentic help for sellers.
- **Shopify:** Sidekick is an admin assistant; Magic generates content.
- **Flipkart:** Flippi, a guided shopping assistant (2023).
- **Mirakl:** AI catalog enrichment and incident triage.
- **Search vendors:** Algolia NeuralSearch and Meilisearch hybrid search combine keyword and vector ranking.

---

## 2. Feature comparison

| Capability | Mercur | Mirakl | Sharetribe | Shopify + apps | Amazon | **PoC today** |
|---|---|---|---|---|---|---|
| Vendor onboarding / KYC | Self-signup + Stripe Express KYC | Portal/API, built-in KYC | Stripe KYC | App forms | Full KYC | Form + admin review |
| Product vs offer | Yes | Yes (EAN matching) | No | No | Yes (ASIN) | 1 offer per variant (seller-owned) |
| Product approval | Staged changes | Catalog moderation | Optional | Varies | Category gating | Only via vendor approval |
| Commission models | %/fixed by seller, category, product… | Seller + category | %, min, fixed | Global/vendor/product | Category % + minimum | Vendor % on reference price |
| Order splitting | Order group → order per seller | Commercial → logistic orders | Transaction per listing | One order, attributed lines | Per-seller shipments | Parent order + custom suborders |
| Per-vendor fulfilment | Yes | Accept → ship | Process-driven | App routing | FBA/FBM | Accept/reject only |
| Inventory per vendor | Per offer | Per offer | Per listing | Locations | Per offer | Medusa stock per variant |
| Payouts | Ledger, Stripe transfers, nightly | Billing cycles | Process-triggered | Via app | DD+7 reserve | Snapshot only |
| Returns / refunds / disputes | Returns + commission refresh + reversals | Incidents, RMA, refunds | Full refunds | Shopify returns | A-to-z, returns | None |
| Reviews | Product + seller | Operator front end | Two-way blind | Apps | Product + seller feedback | None |
| Q&A | Vendor chat | Messaging | Inquiries | Apps | AI answers (unverified) | None |
| Search & discovery | Algolia/Meilisearch | Operator front end | Listing search | Shopify search | A9 + AI | First 100 products |
| Seller performance | — | Scorecards, auto-suspend | — | Limited | ODR, LSR, cancel rate | None |
| Staff roles | 5 seller roles | Shop users | Operator | Sub-users | Permissions | None |
| AI | Agent-friendly codebase | Catalog/incident AI | — | Sidekick/Magic | Rufus, Seller Assistant | None |

---

## 3. Architecture patterns

1. **Multi-seller cart → orders.**
   - **Parent order + per-seller suborders.** Used by Mercur, Mirakl and the Medusa recipe. It is the dominant pattern: one checkout and one payment for the shopper, with independent state, fulfilment, commission and payout per seller. The PoC already uses this shape (parent native order + `vendor_suborder`).
   - **One order with vendor-attributed lines.** Used by the Shopify apps. Simple, but cancellations and returns become line bookkeeping.
   - **Separate checkout per seller.** Simplest money flow, worst UX.
2. **Seller-owned products vs product/offer separation.**
   - Offers prevent duplicate listings and enable price competition (buy box), but need GTIN matching and content governance.
   - Seller-owned products are the right MVP choice.
3. **Seller acceptance before capture.** Authorise at checkout and capture once sellers accept (Mirakl, Mercur). This avoids refunding stock-outs; it needs authorise/capture support from the payment provider.
4. **Ledger-based settlement.**
   - Credits per delivered or closed line (line total − commission − taxes withheld), debits for refunds and reversals, then periodic payout runs.
   - Hold periods: Amazon DD+7, Mirakl 10-day cycles, Mercur nightly.
5. **Commission snapshot at order time.** Rates are resolved and stored per line at checkout and recalculated only on explicit order events, never when a rule changes.
6. **Merchant of record.** Whether the platform or the seller is merchant of record decides dispute liability and, in India, who issues the GST invoice.
7. **Explicit order state machine with actors and timers.** Seller SLAs, auto-cancel and review windows are data, not ad-hoc code (Sharetribe, Mirakl).
8. **Role-aware assistants calling live APIs.** Used by Amazon's shopping assistant and Shopify Sidekick. Catalog and policy knowledge is retrieved; orders, stock and payouts are read live under the user's permissions.

---

## 4. Topic notes for NexaMart

| Topic | What leading platforms do | Recommendation for NexaMart |
|---|---|---|
| Vendor management | Application → KYC → approval → active; suspension with reasons; member roles | Keep the vendor status machine; add business details (GSTIN, PAN, bank, pickup pincode), document upload, verification checklist, vendor members (owner/staff) |
| Commission | Rules by seller and category; % and fixed; snapshot | Rules engine with precedence vendor+category > vendor > category > global; `percent_bps` + `fixed_amount`; versioned rules; per-line commission lines |
| Order splitting | Parent + seller orders | Keep parent order + `vendor_suborder`; add fulfilment states driven by Medusa native fulfilments on the parent order |
| Inventory | Per offer / per location | One Medusa **stock location per vendor**; offers draw from the vendor's location; low-stock thresholds |
| Payouts | Ledger + cycles + holds | Ledger entries; weekly simulated payout runs; hold until delivered + return window (7 days) |
| Returns & refunds | RMA per seller order; refund + commission reversal | Medusa returns on the parent order scoped to a vendor's lines; refund through the parent payment; ledger reversal |
| Discovery & search | Facets, typo tolerance, hybrid semantic | Medusa Search module (PostgreSQL provider: tsvector + pg_trgm) for keyword + facets; semantic search arrives with the future chatbot integration (deferred) |
| Analytics | Seller and operator dashboards | Daily rollups from orders and ledger; first-party page-view events for conversion rate |
| Customer experience | Reviews, Q&A, wishlist, tracking, returns | All in MVP except Q&A and seller reviews, which come in the second wave |
| AI | Shopping assistant, seller assistant, catalog enrichment | **Deferred:** your existing RAG chatbot integrates later through user-scoped APIs and a content API (RAG_ARCHITECTURE.md) |

---

## 5. MVP vs advanced

**Essential (MVP):**
- Vendor onboarding with admin approval, business details and document upload. KYC itself is simulated locally.
- Seller-owned products with an approval queue (draft → pending → published / rejected).
- Categories and brands; images; variants.
- Parent order + vendor suborders with fulfilment, shipment and tracking, cancellation and returns.
- Commission rules (global / category / vendor, % and fixed), snapshotted; ledger; simulated payouts with holds.
- Per-vendor inventory through stock locations; low-stock flags.
- Keyword search with filters, sorting and pagination.
- Product reviews with moderation; wishlist.
- Coupons (Medusa promotions); COD + an online test gateway; pincode serviceability.
- Customer account: addresses, password recovery, order tracking, returns.
- Transactional email notifications.
- Admin dashboard KPIs.
- Owner/staff roles for vendors; marketplace staff roles for admins.
- (Revision 2: the AI customer assistant moved out of scope. The marketplace keeps an integration boundary instead.)

**Advanced (after MVP):**
- Product/offer model with GTIN matching and a buy box.
- Seller performance scorecards with automatic warnings and suspension.
- Seller reviews, Q&A and buyer–seller messaging.
- Dispute/claims workflow with SLA timers.
- Tiered or promotional commission and subscription fees; real split payments (Razorpay Route / Cashfree Easy Split).
- Multi-currency and multi-warehouse fulfilment by the platform.
- AI listing enrichment for vendors, AI incident triage, sponsored listings.

---

## 6. India-specific requirements

- **GST TCS (Section 52, CGST Act):**
  - E-commerce operators collect TCS on the net taxable supplies made through them.
  - The rate has been **0.5%** since 10 July 2024 (0.25% CGST + 0.25% SGST, or 0.5% IGST). The earlier rate was 1%.
  - Operators file GSTR-8 monthly.
- **Income-tax TDS (Section 194-O):** 0.1% from 1 October 2024; 5% without PAN.
- **Invoicing:** in the marketplace model the seller invoices the buyer, and the platform invoices the seller for commission and fees with 18% GST.
- **Consumer Protection (E-Commerce) Rules 2020:** display seller details and country of origin; appoint a grievance officer (acknowledge in 48 h, resolve in 1 month); obtain seller undertakings.
- **Payments:**
  - Razorpay, Cashfree and PayU support split settlements (Razorpay Route, Cashfree Easy Split, PayU Split Settlements); Route access needs eligibility approval.
  - **COD is large** (a reported 76% of Meesho's orders in FY25), which brings COD fees, return-to-origin (RTO) handling and COD eligibility rules with it.
- **Pincode serviceability:** check delivery pincode, weight and COD availability on the product page and at checkout.
- **Fees:** the market trend is low or zero commission on low-priced items (Meesho 0%; Flipkart 0% below ₹1,000; Amazon.in 0% referral below ₹300 in 135+ categories) with fixed, closing, shipping and collection fees. The fee engine should model more than one fee type.

For NexaMart these are **simulated demonstration rules**, not tax or legal advice. Rates must be confirmed with a tax adviser before any real use.

---

## 7. Features adopted for NexaMart

| Area | Adopted | Source of the idea |
|---|---|---|
| Orders | Parent order + vendor suborder with its own state machine and SLA (auto-cancel after 48 h without acceptance) | Mirakl, Mercur, Sharetribe |
| Money | Commission lines snapshotted per order line; ledger; payout runs with hold until delivered + 7 days; reversals | Mercur, Amazon DD+7 |
| Fees | Commission % + fixed per order line, by category/vendor; India TCS 0.5% and TDS 0.1% shown as simulated deductions | Flipkart, Amazon.in, GST rules |
| Catalog | Seller-owned products, approval queue with reasons and revision requests | Mercur product changes |
| Vendors | Owner + staff members with role flags | Mercur teams |
| Discovery | Keyword + facets now; semantic ranking later through the external chatbot | Algolia/Meilisearch hybrid |
| Trust | Product reviews (verified purchase), moderation; seller rating from delivered-order reviews | Mercur, Amazon |
| AI (deferred) | Integration boundary: live data only through user-scoped APIs, policies as content | Rufus, Sidekick, Seller Assistant |

---

## 8. What Medusa provides vs what is custom

| Capability | Medusa (2.22) | NexaMart work |
|---|---|---|
| Products, variants, options, categories, collections, tags, types, images | Native Product module | Approval workflow, brand model, attributes per category |
| Prices, price lists, tax-inclusive pricing | Native Pricing module | INR price preferences |
| Promotions, coupons, campaigns, budgets | Native Promotion module | Vendor-funded vs platform-funded attribution |
| Cart, checkout, orders, returns, exchanges, claims, edits | Native Cart/Order modules + core workflows | Vendor-scoped wrappers, suborder states |
| Payments (providers, capture, refunds) | Native Payment module | Razorpay test provider, COD |
| Fulfilment, shipping options, profiles | Native Fulfillment module | Pincode serviceability, vendor pickup locations |
| Inventory, stock locations, reservations | Native | One location per vendor, low-stock thresholds |
| Tax | Native Tax module with providers | Custom GST provider (CGST/SGST/IGST) |
| Customers, addresses, groups, auth, password reset | Native | Storefront pages, email templates |
| Notifications | Native module (local, SendGrid; Resend guide) | Templates, subscribers |
| Files | Native (local, S3) | Image upload in vendor portal |
| Search | Search module with PostgreSQL provider (v2.21.1+) | Index definitions, facets, suggestions |
| Admin dashboard extensions | Widgets, UI routes, settings pages | All marketplace admin pages |
| RBAC for admins | Enterprise-licensed only | Own role/policy middleware |
| Vendors, offers, suborders, commission, payouts, reviews, wishlist, Q&A, tickets, audit log, content pages | — | Custom modules (AI deferred) |

---

## 9. Sources

Medusa: https://docs.medusajs.com/resources/recipes/marketplace · https://docs.medusajs.com/resources/recipes/marketplace/examples/vendors ·
https://docs.medusajs.com/resources/commerce-modules/inventory/inventory-in-flows · https://github.com/medusajs/medusa/blob/develop/ENTERPRISE-LICENSE.md ·
https://docs.medusajs.com/resources/infrastructure-modules/search

Mercur: https://github.com/mercurjs/mercur · https://github.com/mercurjs/mercur/releases · https://docs.mercurjs.com/learn/architecture.md ·
https://docs.mercurjs.com/platform/offer/concepts/what-is-an-offer.md · https://docs.mercurjs.com/platform/commission/concepts/rule-matching.md ·
https://docs.mercurjs.com/platform/commission/concepts/order-commission-lines.md · https://docs.mercurjs.com/platform/payout/concepts/payout-pipeline.md ·
https://docs.mercurjs.com/resources/integrations/stripe-connect.md · https://docs.mercurjs.com/platform/store/concepts/team.md ·
https://docs.mercurjs.com/platform/product-edit/concepts/status-and-auto-confirm.md

Mirakl: https://www.mirakl.com/products/mirakl-marketplace-platform · https://developer.mirakl.com/content/product/mmp/rest/seller/openapi3/offers ·
https://developer.mirakl.com/content/product/mmp/rest/front/openapi3/orders/or11 · https://developer.mirakl.com/content/product/mmp/rest/seller/openapi3/incidents ·
https://docs.stripe.com/use-stripe-apps/mirakl/payouts · https://docs.adyen.com/plugins/mirakl/reconciliation-and-invoices

Sharetribe: https://www.sharetribe.com/docs/concepts/transactions/transaction-process/ · https://www.sharetribe.com/docs/concepts/payments/payments-overview/ ·
https://www.sharetribe.com/docs/concepts/pricing-and-commissions/commissions-and-monetizing-your-platform/ · https://www.sharetribe.com/docs/concepts/transactions/reviews/

Shopify: https://apps.shopify.com/multi-vendor-marketplace · https://apps.shopify.com/SHIPTURTLE · https://shopify.dev/docs/apps/build/sales-channels ·
https://help.shopify.com/en/manual/shopify-admin/productivity-tools/sidekick

Amazon: https://sell.amazon.com/blog/buy-box-featured-offer · https://sell.amazon.com/learn/faq · https://sell.amazon.com/pricing · https://pay.amazon.com/help/201212330 ·
https://www.aboutamazon.com/news/retail/amazon-rufus-ai-assistant-personalized-shopping-features

India: https://gstcouncil.gov.in/sites/default/files/2024-09/central-tax-15-2024-11072024.pdf · https://taxguru.in/income-tax/section-194-o-amendment-lower-tds-rate-e-commerce-payments.html ·
https://www.indialaw.in/guides/civil/consumer-protection-e-commerce-rules/ · https://razorpay.com/docs/payments/route/ · https://www.cashfree.com/docs/payments/split/overview ·
https://docs.payu.in/docs/split-settlments · https://seller.flipkart.com/fees-and-commission · https://sell.amazon.in/fees-and-pricing ·
https://meesho.io/news/meesho-becomes-the-first-e-commerce-marketplace-to-offer-zero-percent-commission-to-sellers

Search/AI: https://www.algolia.com/products/features/neuralsearch · https://www.meilisearch.com/docs/capabilities/hybrid_search/overview
