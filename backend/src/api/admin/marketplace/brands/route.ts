import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MarketplaceConflict } from "../../../../workflows/marketplace/business-verification"
import { resolveCatalogExt } from "../../../../workflows/marketplace/catalog-taxonomy"
import { withConflicts } from "../../../utils/conflict"
import { CreateBrandBody } from "../catalog-validators"

/** All brands (active and inactive), by name. */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const brands = await resolveCatalogExt(req.scope).listBrands({}, { order: { name: "ASC" }, take: 5000 })
  res.json({ brands })
}

export const POST = withConflicts(async (req: MedusaRequest<CreateBrandBody>, res: MedusaResponse) => {
  const catalogExt = resolveCatalogExt(req.scope)
  const body = req.validatedBody
  if ((await catalogExt.listBrands({ slug: body.slug })).length) {
    throw new MarketplaceConflict(`A brand with slug ${body.slug} already exists`, "brand_slug_exists")
  }
  const brand = await catalogExt.createBrands(body)
  res.status(201).json({ brand })
})
