/*
 * Catalog photos ship with the storefront under /catalog/<leaf>/<key>-<width>.webp, in two widths (480 and 1000 px,
 * square). Medusa stores them as absolute URLs so the admin can show them; the storefront always serves them from its
 * own origin, so local and hosted catalogs work whatever base URL the seed used. Other image URLs pass through.
 */
const CATALOG = /^(?:https?:\/\/[^/]+)?(\/catalog\/[a-z0-9-]+\/[a-z0-9-]+)-(?:480|1000)\.webp$/

export const CATALOG_WIDTHS = [480, 1000] as const

/** `/catalog/<leaf>/<key>` for a catalog photo URL (any origin, either width), otherwise null. */
export function catalogPhotoKey(src: string | null | undefined): string | null {
  return src ? (CATALOG.exec(src)?.[1] ?? null) : null
}

/**
 * `src`/`srcSet` for an image shown `small` (thumbnails up to ~160 px: the 480 px file) or `large` (cards and galleries:
 * both widths, so the browser picks by `sizes`).
 */
export function imageSources(src: string, display: "small" | "large"): { src: string; srcSet?: string } {
  const key = catalogPhotoKey(src)
  if (!key) return { src }
  if (display === "small") return { src: `${key}-480.webp` }
  return { src: `${key}-1000.webp`, srcSet: `${key}-480.webp 480w, ${key}-1000.webp 1000w` }
}
