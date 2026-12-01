import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { MarketplaceConflict } from "../../../../../workflows/marketplace/business-verification"
import { resolveCatalogExt } from "../../../../../workflows/marketplace/catalog-taxonomy"
import { withConflicts } from "../../../../utils/conflict"
import { UpdateBrandBody } from "../../catalog-validators"

/** Update or deactivate a brand. An inactive brand is hidden from the store and can't be given to new products. */
export const POST = withConflicts(async (req: MedusaRequest<UpdateBrandBody>, res: MedusaResponse) => {
  const catalogExt = resolveCatalogExt(req.scope)
  const [brand] = await catalogExt.listBrands({ id: req.params.id })
  if (!brand) throw new MedusaError(MedusaError.Types.NOT_FOUND, `Brand ${req.params.id} not found`)
  const body = req.validatedBody
  if (body.slug && body.slug !== brand.slug && (await catalogExt.listBrands({ slug: body.slug })).length) {
    throw new MarketplaceConflict(`A brand with slug ${body.slug} already exists`, "brand_slug_exists")
  }
  const updated = await catalogExt.updateBrands({ id: brand.id, ...body })
  res.json({ brand: updated })
})
