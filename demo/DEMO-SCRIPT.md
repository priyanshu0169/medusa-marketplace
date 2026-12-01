# Demo script: legacy fixture walkthrough (about 15 minutes)

**Before you start**
- PostgreSQL, the backend and the storefront are running (see docs/LOCAL_DEVELOPMENT.md) and seeded with the legacy fixture (`npm run seed:legacy` in backend). Start the storefront with `npm run demo` (production build), not `npm run dev`.
- Open four browser tabs:
  - **Storefront:** <http://localhost:8000>
  - **Vendor portal:** <http://localhost:8000/vendor>, logged in as Cedar (`orders@cedar-wellness.example` / `demo-vendor-1`). Use a separate browser profile or a private window so its login stays separate from the buyer's.
  - **Admin:** <http://localhost:9100/app> (the local admin user you created; the e2e script expects `admin@marketplace.example` with `ADMIN_PASSWORD`, default `demo-admin-1`), on the **Marketplace** page.
  - A spare private window for registering a new vendor, and another for registering a new shopper.

`npm run demo` in `e2e/` performs the same steps automatically and refreshes the screenshots in `demo/screenshots/`.

| # | Step | What to point out | Screenshot |
|---|---|---|---|
| 1 | Storefront: **Sign in** as Morgan Lee (`purchasing@northside-clinic.example` / `demo-buyer-1`; the logins are listed on the sign-in page). Channel = *Business (B2B)* | One unified catalog, 9 products, each "Sold & shipped by" one of 3 vendors. The header shows who is signed in | `01-unified-catalog.png` |
| 2 | Add **Nitrile Exam Gloves** (Apex), **Adjustable Rolling Stool** (Brightline), **Insulated Water Bottle** (Cedar), then open **Cart** | Each add shows a notification and the cart badge updates without a page reload. One cart and one checkout with a server-calculated total of **$139.70**. The shopper sees only products and prices; the vendor split and the fees ($100 → $110 / $90 / $20 for the stool) stay internal and show up in the admin in step 6 | `02-mixed-vendor-cart.png` |
| 3 | **Continue to payment**, choose **Pay by invoice**, **Place order**. (Or pay with **PayPal** in the sandbox popup, using a PayPal sandbox buyer account) | Two-step checkout. PayPal is PayPal's own sandbox checkout: test account, test money. After payment, a progress overlay, then the thank-you page: one order, three packages. Apex and Brightline (API integrations) confirm immediately; Cedar shows **Waiting for seller**. The page updates itself when Cedar decides | `02b-checkout-paypal.png`, `03-order-confirmation-awaiting-vendor.png` |
| 4 | Vendor portal (Cedar) → **Orders** | Cedar sees only its own part: items, ship-to, **in stock** next to each line, its payout | `04-vendor-portal-inbox.png` |
| 5 | Click **Accept order**, then refresh the buyer's confirmation | Stock 40 → 39; vendor order ID `VP-…`; all three suborders accepted | `05-vendor-portal-accepted.png`, `06-order-confirmation-all-accepted.png` |
| 6 | Admin → **Marketplace** | Vendor registry: Apex/Brightline are mock APIs with simulation modes, Cedar is a portal vendor. The order block shows the three suborders, each through its own adapter; expand **Attempts** for the payloads and the vendor's decision | `07-admin-marketplace.png` |
| 7 | Admin: set **Brightline** to *Timeout after receiving*. Storefront: order gloves, stool and **6 × Non-Slip Exercise Mat** | Apex **Confirmed**; Brightline **Awaiting seller confirmation** (not resent automatically); Cedar **Waiting for seller** | `08-partial-failure-confirmation.png` |
| 8 | Vendor portal (Cedar): open the new order | **Accept is disabled**: 6 ordered, 5 in stock. Enter a reason and **Reject order**; the reservation is released | `09-vendor-portal-short-stock.png` |
| 9 | Admin: open that order, **Retry safely** on Brightline, then look at **Vendor-side view**. Set Brightline back to *Accept* | Retry finds the order already at the vendor and adopts it, so there's still one record for that key. Parent becomes *partially failed* | `10-…`, `11-admin-after-safe-retry.png` |
| 10 | Private window: <http://localhost:8000/vendor/register>, register a made-up `.example` company | Self-service sign-up; the vendor starts as **pending review** | `12-vendor-registration.png` |
| 11 | Upload `storefront/public/sample-vendor-catalog.csv` | The CSV is previewed and checked before upload. Products are created as **drafts**, not visible in the storefront | `13-vendor-csv-preview.png`, `14-vendor-products-pending-review.png` |
| 12 | Admin → Marketplace → **Vendor applications** → **Approve vendor** | The vendor becomes active and its 3 products are published; they now appear in the storefront catalog. Northwind Linen is another pending application you can approve or reject (a reason is required) | `15-admin-vendor-applications.png`, `16-vendor-approved-products-live.png` |
| 13 | Storefront → **My orders**; then click **Consumer (B2C)** in the header, and back to **Business (B2B)** | Buyer history; the consumer channel hides business-only products (e.g. the LED exam light), enforced by Medusa sales channels | `17-buyer-order-history.png`, `18-consumer-channel.png` |
| 14 | Private window: click **Add to cart** without signing in, then **Create an account** | Shoppers are asked to sign in only when they start buying. Sign-up uses Medusa's own customer accounts; afterwards the shopper is back in the catalog, signed in, and checkout is pre-filled with their name. **Sign out** ends the session | `19-buyer-registration.png`, `20-buyer-checkout.png` |

**Talking points**
- Checkout has no vendor-specific `if`s. Each vendor's `adapter_type` resolves its integration from the registry.
- An API vendor answers through its adapter. A vendor without an API works in the portal and decides against real stock.
- Onboarding is self-service, but nothing goes live without admin approval.
- Shoppers have their own accounts and only see what they are buying. Vendor routing and fees are internal.
- Everything shown is simulated: no money moves, and the integrations are mocks. See README §8 for what a production version still needs.
