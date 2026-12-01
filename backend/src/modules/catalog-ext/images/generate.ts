/**
 * Deterministic product placeholder images, framework-free.
 *
 * The SVG depends only on (key, title, category): colours, pattern and angle come from an FNV-1a hash of the key,
 * and all text is XML-escaped. The output contains no script, foreignObject, href or event attribute, so it is
 * safe to serve from the backend's static file route.
 */

export const IMAGE_SIZE = 800
const LINE_CHARS = 22
const MAX_LINES = 3

/** 32-bit FNV-1a. */
export function fnv1a(input: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h >>> 0
}

export function escapeXml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c]!)
}

/** Removes control characters that are invalid in XML 1.0. */
const clean = (s: string) => String(s ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g, "").trim()

/** Word-wraps text to at most `maxLines` lines of `width` characters; long words are split; overflow ends in "…". */
export function wrapTitle(text: string, width = LINE_CHARS, maxLines = MAX_LINES): string[] {
  const words = clean(text).split(/\s+/).filter(Boolean)
  const pieces = words.flatMap((w) => (w.length <= width ? [w] : w.match(new RegExp(`.{1,${width}}`, "g"))!))
  const lines: string[] = []
  let i = 0
  while (i < pieces.length && lines.length < maxLines) {
    let line = pieces[i++]
    while (i < pieces.length && line.length + 1 + pieces[i].length <= width) line += " " + pieces[i++]
    lines.push(line)
  }
  if (i < pieces.length) {
    const last = lines[maxLines - 1]
    lines[maxLines - 1] = (last.length >= width ? last.slice(0, width - 1) : last) + "…"
  }
  return lines
}

export type ImageSpec = { key: string; title: string; category: string }

export function imageTraits(key: string) {
  const h = fnv1a(key)
  const hue = h % 360
  const hue2 = (hue + 30 + ((h >>> 9) % 90)) % 360
  const pattern = (["stripes", "dots", "waves"] as const)[(h >>> 17) % 3]
  const angle = (h >>> 20) % 180
  return { hue, hue2, pattern, angle }
}

function patternMarkup(pattern: "stripes" | "dots" | "waves", angle: number): string {
  switch (pattern) {
    case "stripes":
      return `<pattern id="p" width="40" height="40" patternUnits="userSpaceOnUse" patternTransform="rotate(${angle})"><rect width="18" height="40" fill="#ffffff" fill-opacity="0.08"/></pattern>`
    case "dots":
      return `<pattern id="p" width="48" height="48" patternUnits="userSpaceOnUse" patternTransform="rotate(${angle})"><circle cx="24" cy="24" r="7" fill="#ffffff" fill-opacity="0.10"/></pattern>`
    case "waves":
      return `<pattern id="p" width="120" height="40" patternUnits="userSpaceOnUse" patternTransform="rotate(${angle})"><path d="M0 20 Q30 0 60 20 T120 20" fill="none" stroke="#ffffff" stroke-opacity="0.12" stroke-width="6"/></pattern>`
  }
}

/** Extra gallery compositions: same colours (from the product key), different layout. */
export const GALLERY_VIEWS = ["detail", "lifestyle"] as const
export type GalleryView = (typeof GALLERY_VIEWS)[number]

/**
 * The SVG document for a product image. Without a view it is the product's main image (unchanged since Phase 1);
 * `detail` and `lifestyle` are gallery variations whose colours come from `colourKey` (the product key), so all three
 * images of a product look like one set.
 */
export function generateProductImageSvg(spec: ImageSpec & { view?: GalleryView; colourKey?: string }): string {
  if (spec.view) return galleryViewSvg(spec as ImageSpec & { view: GalleryView; colourKey?: string })
  const { key, title, category } = spec
  const { hue, hue2, pattern, angle } = imageTraits(key)
  const lines = wrapTitle(title)
  const lineHeight = 64
  const firstY = IMAGE_SIZE / 2 - ((lines.length - 1) * lineHeight) / 2 + 20
  const text = lines
    .map((l, i) => `<text x="400" y="${firstY + i * lineHeight}" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="52" font-weight="700" fill="#ffffff">${escapeXml(l)}</text>`)
    .join("")
  const label = escapeXml(wrapTitle(category, 30, 1)[0] ?? "")
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${IMAGE_SIZE}" height="${IMAGE_SIZE}" viewBox="0 0 ${IMAGE_SIZE} ${IMAGE_SIZE}" role="img" aria-label="${escapeXml(clean(title))}">` +
    `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue},62%,42%)"/><stop offset="1" stop-color="hsl(${hue2},58%,30%)"/></linearGradient>${patternMarkup(pattern, angle)}</defs>` +
    `<rect width="${IMAGE_SIZE}" height="${IMAGE_SIZE}" fill="url(#g)"/><rect width="${IMAGE_SIZE}" height="${IMAGE_SIZE}" fill="url(#p)"/>` +
    `<rect x="48" y="48" rx="22" width="${Math.min(704, 40 + label.length * 17)}" height="56" fill="#000000" fill-opacity="0.25"/>` +
    `<text x="68" y="86" font-family="Arial, Helvetica, sans-serif" font-size="28" fill="#ffffff">${label}</text>` +
    text +
    `<text x="752" y="752" text-anchor="end" font-family="Arial, Helvetica, sans-serif" font-size="24" fill="#ffffff" fill-opacity="0.7">NexaMart</text>` +
    `</svg>`
  )
}

function galleryViewSvg({ title, category, view, key, colourKey }: ImageSpec & { view: GalleryView; colourKey?: string }): string {
  const { hue, hue2, pattern, angle } = imageTraits(colourKey ?? key)
  const name = escapeXml(clean(title))
  const label = escapeXml(wrapTitle(category, 30, 1)[0] ?? "")
  const initials = escapeXml(
    clean(title)
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? "")
      .join("")
  )
  const head = `<svg xmlns="http://www.w3.org/2000/svg" width="${IMAGE_SIZE}" height="${IMAGE_SIZE}" viewBox="0 0 ${IMAGE_SIZE} ${IMAGE_SIZE}" role="img" aria-label="${name} (${view})">`
  const font = `font-family="Arial, Helvetica, sans-serif"`
  if (view === "detail") {
    // Close-up: the pattern enlarged, a large monogram and the category.
    return (
      head +
      `<defs><radialGradient id="g" cx="0.3" cy="0.3" r="0.9"><stop offset="0" stop-color="hsl(${hue2},60%,48%)"/><stop offset="1" stop-color="hsl(${hue},58%,26%)"/></radialGradient>${patternMarkup(pattern, (angle + 45) % 180)}</defs>` +
      `<rect width="${IMAGE_SIZE}" height="${IMAGE_SIZE}" fill="url(#g)"/><rect width="${IMAGE_SIZE}" height="${IMAGE_SIZE}" fill="url(#p)" transform="scale(2)"/>` +
      `<circle cx="400" cy="380" r="210" fill="#ffffff" fill-opacity="0.12"/>` +
      `<text x="400" y="440" text-anchor="middle" ${font} font-size="170" font-weight="700" fill="#ffffff">${initials}</text>` +
      `<text x="400" y="680" text-anchor="middle" ${font} font-size="30" fill="#ffffff" fill-opacity="0.85">${label} · detail</text>` +
      `</svg>`
    )
  }
  // Lifestyle: a light scene with the product as a card on a surface.
  const lines = wrapTitle(title, 24, 2)
  return (
    head +
    `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="hsl(${hue},40%,92%)"/><stop offset="1" stop-color="hsl(${hue2},35%,80%)"/></linearGradient>${patternMarkup(pattern, angle)}</defs>` +
    `<rect width="${IMAGE_SIZE}" height="${IMAGE_SIZE}" fill="url(#g)"/>` +
    `<rect y="560" width="${IMAGE_SIZE}" height="240" fill="hsl(${hue2},30%,70%)"/>` +
    `<rect x="210" y="170" rx="28" width="380" height="430" fill="hsl(${hue},62%,42%)"/><rect x="210" y="170" rx="28" width="380" height="430" fill="url(#p)"/>` +
    lines.map((l, i) => `<text x="400" y="${360 + i * 48}" text-anchor="middle" ${font} font-size="34" font-weight="700" fill="#ffffff">${escapeXml(l)}</text>`).join("") +
    `<ellipse cx="400" cy="620" rx="210" ry="18" fill="#000000" fill-opacity="0.12"/>` +
    `<text x="48" y="752" ${font} font-size="26" fill="hsl(${hue},45%,30%)">${label}</text>` +
    `</svg>`
  )
}

/** File name for an image key: stable, safe characters only. */
export function imageFileName(key: string): string {
  const slug = key.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "image"
  return `nx-${slug}-${fnv1a(key).toString(16).padStart(8, "0")}.svg`
}
