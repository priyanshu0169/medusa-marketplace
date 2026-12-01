import type { CSSProperties } from "react"

// Synthetic products have no photos: a tinted tile with the product's initials stands in.
const TILE_COLORS = ["#2563eb", "#d97706", "#059669", "#7c3aed", "#db2777", "#0891b2", "#4f46e5", "#ca8a04"]
const tileColor = (key: string) => TILE_COLORS[[...key].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % TILE_COLORS.length]

/** The product's first image, or the initials tile (used by catalog cards and the product page). */
export function ProductTile({ title, image, className = "thumb" }: { title: string; image?: string | null; className?: string }) {
  if (image) {
    // Medusa image URLs can point anywhere, so a plain <img> avoids next/image domain config.
    // eslint-disable-next-line @next/next/no-img-element
    return <img className={`${className} photo`} src={image} alt={title} />
  }
  return (
    <div className={className} style={{ "--tile": tileColor(title) } as CSSProperties} aria-hidden>
      {title.split(/\s+/).slice(0, 2).map((w) => w[0]).join("")}
    </div>
  )
}
