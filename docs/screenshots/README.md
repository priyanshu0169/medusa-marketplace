# Screenshots

## Available now

`demo/screenshots/` holds 21 screenshots of the running application, captured by the Playwright script
`e2e/demo.spec.ts`. They show the **earlier build with the legacy demo fixture** (USD, "Meridian" branding):
catalog, mixed-vendor cart, checkout, order confirmation, vendor portal inbox and decisions, vendor registration
and CSV upload, admin vendor applications, safe retry, buyer accounts and the product page. The walkthrough is in
[demo/DEMO-SCRIPT.md](../../demo/DEMO-SCRIPT.md).

## Still to capture (NexaMart India build)

Capture from a local stack seeded with `npm run seed` (synthetic data only), at 1440×900, and save the files here.

| File | Screen | Status |
|---|---|---|
| `homepage.png` | Homepage with categories, best sellers and sellers (Phase 2) | To capture |
| `search.png` | Search results with filters and facets (Phase 2) | To capture |
| `product-detail.png` | Product page with brand, specifications, seller card and reviews (Phase 2) | To capture |
| `cart.png` | Cart grouped by seller | To capture |
| `checkout-cod.png` | Checkout with cash on delivery | To capture |
| `vendor-portal.png` | Vendor portal order inbox | To capture |
| `admin-approvals.png` | Admin → Approvals (product moderation, business verifications) | To capture |
| `admin-catalog.png` | Admin → Catalog (brands, GST and HSN, attributes) | To capture |
| `business-verification.png` | `/account/business` application form and status | To capture |

`e2e/storefront.spec.ts` drives most of these pages and can be extended with `page.screenshot()` calls.
