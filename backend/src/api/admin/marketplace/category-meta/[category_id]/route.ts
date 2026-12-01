import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError, Modules } from "@medusajs/framework/utils"
import { categoryChain } from "../../../../../modules/catalog-ext/rules/attributes"
import { effectiveGstSlab } from "../../../../../modules/catalog-ext/rules/gst"
import { resolveCatalogExt } from "../../../../../workflows/marketplace/catalog-taxonomy"
import { CategoryMetaBody } from "../../catalog-validators"

async function categoryAndChain(req: MedusaRequest) {
  const categories = await req.scope
    .resolve(Modules.PRODUCT)
    .listProductCategories({}, { select: ["id", "parent_category_id"], take: 5000 })
  const byId = new Map(categories.map((c) => [c.id, { id: c.id, parent_category_id: c.parent_category_id ?? null }]))
  if (!byId.has(req.params.category_id)) {
    throw new MedusaError(MedusaError.Types.NOT_FOUND, `Category ${req.params.category_id} not found`)
  }
  return categoryChain(req.params.category_id, byId)
}

async function view(req: MedusaRequest) {
  const chain = await categoryAndChain(req)
  const metas = await resolveCatalogExt(req.scope).listCategoryMetas({ category_id: chain })
  const own = metas.find((m) => m.category_id === req.params.category_id) ?? null
  const effective = effectiveGstSlab(chain, new Map(metas.map((m) => [m.category_id, m])))
  return { category_meta: own, effective }
}

/** The category's own record (or null) and the values it effectively uses (own, inherited or the 18% default). */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  res.json(await view(req))
}

/** Creates or updates the category's own record. Applies to products created or re-categorised afterwards. */
export async function POST(req: MedusaRequest<CategoryMetaBody>, res: MedusaResponse) {
  await categoryAndChain(req)
  const catalogExt = resolveCatalogExt(req.scope)
  const [own] = await catalogExt.listCategoryMetas({ category_id: req.params.category_id })
  if (own) await catalogExt.updateCategoryMetas({ id: own.id, ...req.validatedBody })
  else await catalogExt.createCategoryMetas({ category_id: req.params.category_id, ...req.validatedBody })
  res.json(await view(req))
}
