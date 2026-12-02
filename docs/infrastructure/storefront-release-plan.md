# Release plan: new storefront to the hosted site (for approval)

Status: **proposed, nothing deployed.** Prepared 2 December 2026. Related: [deployment-strategy.md](deployment-strategy.md),
[production-readiness-audit.md](production-readiness-audit.md).

## 1. What would be released

| | |
|---|---|
| Branch | `release/nexamart-storefront`, built on `priyanshu0169/medusa-marketplace` `main` (`318790a`) with the verified tree of local commit `bb32308` |
| Candidate commit | `bb32308` "Storefront: fix tablet overflow on product pages; e2e covers photos and demo reviews" (local verification passed on 2 Dec 2026: backend unit 133/133, all 9 HTTP integration specs, storefront unit 46/46, typecheck, production build, browser spec 5/5 at 1360, 820 and 390 px) |
| Commits since the deployed version | `0ca4c1f` (live on Vercel and Render) → 13 Phase 0/1 commits → 9 Phase 2 commits (`f757bf9` … `bb32308`) |
| Contents | Phase 0 hardening (rate limits, PayPal server verification, `Secure` cookies, demo-password policy), Phase 1 India catalog (INR, GST, COD, business accounts, moderation, brands, attributes), Phase 2 storefront (search, homepage, listings, product pages, vendor storefronts, reviews with demo disclosure, wishlist, account, catalog photography), Next.js 16.4.6 |

**The storefront cannot be released on its own.** It calls Store APIs that the deployed backend (`0ca4c1f`) doesn't
have: `/store/marketplace/home`, `/search`, `/search/suggestions`, `/categories`, `/vendors/:code`,
`/products/:handle/extras`, `/products/:handle/reviews` and `/wishlist`. The backend and the database must be upgraded
first.

## 2. Database changes (need your approval)

**New migrations** since `0ca4c1f`. All are additive: new tables and columns, and the extensions `pg_trgm`, `unaccent`
and `fuzzystrmatch`.

- `catalog-ext/Migration20261116062906`
- `marketplace/Migration20261116062907`
- `marketplace/Migration20261116080648`
- `engagement/Migration20261117112656`
- `catalog-search/Migration20261117112658`
- `catalog-search/Migration20261117120000`

**Data steps.** The hosted database holds the legacy USD demo catalog. Upgrading it needs these steps
(README "Upgrading a database seeded with the legacy data"):

1. `npx medusa db:migrate`
2. `npm run backfill:ownership`
3. `npm run seed -- full`, with `NEXAMART_MEDIA_BASE_URL=https://medusa-marketplace-storefront.vercel.app`
4. `npm run retire:usd`

The seed refuses `NODE_ENV=production`. On a non-local database it gives every demo login a **random** password,
printed once, so no published password works on the hosted site. Reviews are seeded as demo data and disclosed as such.

**Recommended:** do all of this on a **Neon branch** (a copy-on-write copy of the current database). Point Render at
the branch only after it has been verified. The current database stays untouched, so rollback means pointing back at
it.

## 3. Environment changes (need your approval)

| Where | Variable | Change |
|---|---|---|
| Render | `DATABASE_URL` | The Neon branch's connection string, at cut-over |
| Render | `MEDUSA_BACKEND_URL` | `https://medusa-marketplace-backend.onrender.com`; HEAD uses it for file URLs and it's unset today |
| Render | `STORE_CORS`, `AUTH_CORS` | Confirm they include `https://medusa-marketplace-storefront.vercel.app` (unverified, dashboard only) |
| Render | `PAYPAL_CLIENT_SECRET` | Must be set for PayPal to be offered; without it, PayPal is hidden and COD still works |
| Render | `REDIS_URL`, `MEDUSA_WORKER_MODE`, `RATE_LIMIT_*` | Leave unset: in-memory, same as today; rate limits default on |
| Vercel | `MEDUSA_BACKEND_URL`, `NEXT_PUBLIC_PAYPAL_CLIENT_ID` | Unchanged for production. For staging, a Preview value scoped to the feature branch that points at the staging backend |

Catalog photos are files in the storefront build (`public/catalog`, 24 MB, 526 files). They need no storage service
and are served by Vercel's CDN with a one-week cache.

## 4. Proposed sequence

| Step | Action | Reversible | Approval |
|---|---|---|---|
| 0 | Local verification: **done** 2 Dec 2026 (see §1) | — | — |
| 1 | Push the release branch `release/nexamart-storefront` to the project repository (`priyanshu0169/medusa-marketplace`) and open a PR into `main`. **Never push to `main` directly**: a push to `main` deploys both services once they track this repository. | Yes | **Yes** (push) |
| 2 | Create Neon branch `release-2026-12`, then run migrations, backfill, seed and retire on it from this machine | Yes (delete the branch) | **Yes** (production data copy, migrations) |
| 3 | Staging: a temporary free Render web service from the feature branch on the Neon branch, plus the Vercel preview of the PR with a branch-scoped `MEDUSA_BACKEND_URL` | Yes (delete the service) | **Yes** (creates a free cloud resource) |
| 4 | Verify staging: the journeys in §5, and local and staging screenshots compared at 1360 and 390 px | — | — |
| 5 | Cut-over: set Render `DATABASE_URL` and `MEDUSA_BACKEND_URL`, then deploy the backend (Render manual deploy of the PR branch, or merge) and wait for `/health` and `/store/marketplace/home` | Yes | **Yes** (production) |
| 6 | Merge the PR into `main`. Vercel builds the storefront (Render rebuilds too; migrations are no-ops). | Yes (Vercel instant rollback) | **Yes** (production) |
| 7 | Live verification (§5). Record the deployed commit from the Vercel and Render dashboards in this file. | — | — |

**Rollback:**
- Vercel instant rollback to the current deployment.
- Render redeploy of `0ca4c1f`, with `DATABASE_URL` set back to the original database.
- No data migration needs undoing, because the original database was never changed.

## 5. Verification checklist (staging, then live)

- Pages: home, `/search?q=saree`, `/c/electronics`, a product page, `/vendors/nx-silicon-bazaar`, `/credits`, login,
  register, wishlist, cart, account, orders.
- Every product image is a `/catalog/...webp` from the storefront origin with status 200, and no generated tiles remain.
- Search: a typo ("sareee") is corrected; suggestions and recent searches work; filters and pagination keep their URL state.
- A product page's variant change updates the price and stock. Buy now goes to checkout.
- Reviews show the "Demo review" tag and the summary note.
- Consumer and Business channel separation, and business verification.
- Cart with two sellers. COD checkout creates an order on the new database, which is demo data. Order tracking.
- Vendor portal sign-in and the admin `/app` sign-in.
- Screenshots of local and live at 1360×900 and 390×844 for home, listing, product, vendor, cart, checkout and account.

## 6. Known risks after release

- Render free tier: the first request after idle takes about a minute (cold start). In-memory sessions and events are
  lost on restart.
- Vercel Hobby is for non-commercial use, which is fine for a portfolio demo.
- Vendor-uploaded images (generated SVGs) are written to Render's ephemeral disk and lost on redeploy. This doesn't
  affect the catalog photos.
- The open findings in `production-readiness-audit.md` still apply. This release is a portfolio demo, not a
  production-ready commerce launch.
