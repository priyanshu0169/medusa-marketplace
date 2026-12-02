import { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { updateProductsWorkflow } from "@medusajs/medusa/core-flows"
import { CATALOG_PHOTOS, CatalogPhotoLeaf } from "./data/catalog-photos"
import { generateProducts, SeedSize } from "./generate"

/*
 * Catalog photography for the NexaMart seed. The photos are openly licensed stock images (Pexels, Unsplash, Wikimedia
 * Commons; sources and licenses in catalog-photos/sources.json) that show each kind of product. The storefront serves
 * them from public/catalog; Medusa stores absolute URLs under NEXAMART_MEDIA_BASE_URL so the admin can show them too.
 */

export const DEFAULT_MEDIA_BASE_URL = "http://localhost:8000"

export function mediaBaseUrl(env: NodeJS.ProcessEnv = process.env): string {
  const raw = (env.NEXAMART_MEDIA_BASE_URL ?? DEFAULT_MEDIA_BASE_URL).trim().replace(/\/+$/, "")
  if (!/^https?:\/\/[^/\s]+$/.test(raw)) throw new Error(`NEXAMART_MEDIA_BASE_URL must be an origin like https://shop.example.com, got "${raw}"`)
  return raw
}

/**
 * Photo paths for one generated product, main image first.
 * - The product's own model has photos: all of them (a gallery), rotated by edition so "X" and "X II" lead with
 *   different photos when there are several.
 * - Otherwise one category photo, picked by product number so neighbours differ. A category photo shows a typical
 *   product of the category, never an unrelated one.
 * - No photos for the category: [] (the product keeps its generated image).
 */
export function photoPaths(
  leaf: CatalogPhotoLeaf | undefined,
  title: string,
  productNumber: number,
  modelCount: number
): string[] {
  if (!leaf) return []
  const model = Object.keys(leaf.models)
    .filter((m) => title.includes(m))
    .sort((a, b) => b.length - a.length)[0]
  const own = model ? leaf.models[model] : []
  if (own.length) {
    const edition = Math.floor((productNumber - 1) / Math.max(1, modelCount))
    const start = edition % own.length
    return [...own.slice(start), ...own.slice(0, start)]
  }
  if (leaf.category.length) return [leaf.category[(productNumber - 1) % leaf.category.length]]
  return []
}

type Counter = (kind: string, what: "created" | "existing" | "repaired", n?: number) => void

/** Gives seeded products their catalog photos (idempotent: products already showing them are left alone). */
export async function seedPhotos(
  container: MedusaContainer,
  size: SeedSize,
  count: Counter,
  modelCounts: Map<string, number>,
  base = mediaBaseUrl()
) {
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const products = generateProducts(size)
  const { data } = await query.graph({
    entity: "product",
    fields: ["id", "handle", "thumbnail", "images.url"],
    filters: { handle: products.map((p) => p.handle) },
  })
  const byHandle = new Map((data as any[]).map((p) => [p.handle, p]))
  const updates: Array<{ id: string; thumbnail: string; images: Array<{ url: string }> }> = []
  for (const gp of products) {
    const p = byHandle.get(gp.handle)
    if (!p) continue
    const n = Number(gp.seed_key.split(":").pop())
    const urls = photoPaths(CATALOG_PHOTOS[gp.category_handle], gp.title, n, modelCounts.get(gp.category_handle) ?? 1).map((path) => base + path)
    if (!urls.length) continue
    const current = (p.images ?? []).map((i: { url: string }) => i.url)
    if (p.thumbnail === urls[0] && current.length === urls.length && current.every((u: string, i: number) => u === urls[i])) {
      count("catalog_photos", "existing")
      continue
    }
    updates.push({ id: p.id, thumbnail: urls[0], images: urls.map((url) => ({ url })) })
  }
  for (let i = 0; i < updates.length; i += 25) {
    await updateProductsWorkflow(container).run({ input: { products: updates.slice(i, i + 25) } as any })
  }
  if (updates.length) count("catalog_photos", "repaired", updates.length)
}

/** True for a URL that points at a catalog photo (any origin). */
export const isCatalogPhoto = (url: string | null | undefined) => Boolean(url && /\/catalog\/[a-z0-9-]+\/[a-z0-9-]+-(480|1000)\.webp$/.test(url))
