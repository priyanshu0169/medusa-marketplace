import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { resolveCatalogExt } from "../../../../workflows/marketplace/catalog-taxonomy"
import { listVisibleProducts, requestChannelIds } from "../catalog-helpers"

/** Active brands that have approved products in the request's channel, with their product counts. */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const products = await listVisibleProducts(req, requestChannelIds(req))
  const counts = new Map<string, number>()
  for (const p of products) if (p.brand?.id) counts.set(p.brand.id, (counts.get(p.brand.id) ?? 0) + 1)
  const brands = counts.size
    ? await resolveCatalogExt(req.scope).listBrands({ id: [...counts.keys()], is_active: true }, { order: { name: "ASC" } })
    : []
  res.json({
    brands: brands.map((b) => ({ id: b.id, name: b.name, slug: b.slug, description: b.description, product_count: counts.get(b.id) ?? 0 })),
  })
}
