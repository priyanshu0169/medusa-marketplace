# Catalog photos

NexaMart's brands, sellers and products are fictional, so product pages use openly licensed stock photographs that
show each *kind* of product. They are representative photos, not pictures of the exact item. The storefront says so
under every gallery ("Representative photo · source") and lists every photo at `/credits`.

## Files

| Path | What |
|---|---|
| `catalog-photos/sources.json` | The curated list: one entry per photo with its leaf category, the model it is shown for (or `null` for a category photo), subject, source page, download URL, license, license URL, author and whether attribution is required. **This is the record of sources and licenses.** |
| `storefront/scripts/catalog-photos.mjs` | Builds everything below from `sources.json` |
| `storefront/public/catalog/<leaf>/<key>-{480,1000}.webp` | Square WebP crops served by the storefront (cards use 480 px, galleries 1000 px) |
| `storefront/src/lib/catalog-credits.json` | Generated: source and license per photo, for captions and `/credits` |
| `backend/src/scripts/nexamart/data/catalog-photos.ts` | Generated: leaf → model → photo paths, read by the seed |
| `catalog-photos/.cache/` | Downloaded originals (git-ignored) |

## Sources and licenses

Only these are accepted (the build script refuses anything else):

| Source | License | Attribution | How the files were obtained |
|---|---|---|---|
| [Pexels](https://www.pexels.com/license/) | Pexels License: free to use and modify, including commercially | Not required | Photos found through web search; files downloaded once from `images.pexels.com` by photo ID. Pexels pages themselves were not scraped. |
| [Wikimedia Commons](https://commons.wikimedia.org/) | CC0, public domain, CC BY, CC BY-SA (versions as recorded per photo) | Required for CC BY / CC BY-SA: author and license are shown in the product caption and on `/credits` | Official MediaWiki API (identified user agent, rate-limited requests) |
| [Unsplash](https://unsplash.com/license) | Unsplash License (Unsplash+ excluded) | Not required | Allowed by the script, but none are used: Unsplash pages are bot-protected, so they were not scraped. |

Not used: images from Amazon, Flipkart, Myntra or any other marketplace or brand website, Google Images, Pinterest, and
anything watermarked.

The current set has 263 photos: 239 from Pexels and 24 from Wikimedia Commons.

## Selection rules

Every photo was checked by eye:

- it clearly shows the product type;
- it has no watermark or overlaid text;
- it has no prominent real brand logo or name (NexaMart's brands are fictional);
- the product dominates, not a person;
- it is of professional quality.

**Fallbacks.** A product uses its model's photos (a gallery of up to two, rotated between editions such as "X" and
"X II"). If a model has no suitable photo, the product uses one category photo of a typical product in that
category, never an unrelated photo.

**Rejected after review (15).** Shots showing Apple or Windows screens, a pressure cooker and a sandal with legible
brand labels, a cricket bat with a brand sticker, and ingredient-only shots (neem leaves, turmeric, amla, onions) that
didn't show the product itself.

## Updating

```bash
# 1. Edit catalog-photos/sources.json (add, remove or reorder entries; "position": "top" etc. overrides the crop)
cd storefront && node scripts/catalog-photos.mjs     # downloads new originals, rewrites the WebP files and both manifests
# 2. Apply to a database (idempotent; only product images change)
cd ../backend && npm run seed -- full                 # or `small`; NEXAMART_MEDIA_BASE_URL sets the URL origin (default http://localhost:8000)
```

Medusa stores absolute URLs (`<NEXAMART_MEDIA_BASE_URL>/catalog/...`) so the admin dashboard can show the photos. The
storefront always serves `/catalog/...` from its own origin, so a database seeded with one origin still works behind
another. For the hosted site, seed with `NEXAMART_MEDIA_BASE_URL=https://<storefront domain>`.
