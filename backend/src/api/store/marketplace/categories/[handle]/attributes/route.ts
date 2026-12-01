import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError, Modules } from "@medusajs/framework/utils"
import { categoryChain, effectiveAttributes } from "../../../../../../modules/catalog-ext/rules/attributes"
import { resolveCatalogExt } from "../../../../../../workflows/marketplace/catalog-taxonomy"

/** The category's effective attribute definitions: its own plus every ancestor's, root first. */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const categories = await req.scope.resolve(Modules.PRODUCT).listProductCategories(
    {},
    { select: ["id", "handle", "parent_category_id", "is_active", "is_internal"], take: 5000 }
  )
  const category = categories.find((c) => c.handle === req.params.handle && c.is_active && !c.is_internal)
  if (!category) throw new MedusaError(MedusaError.Types.NOT_FOUND, `Category ${req.params.handle} not found`)
  const byId = new Map(categories.map((c) => [c.id, { id: c.id, parent_category_id: c.parent_category_id ?? null }]))
  const chain = categoryChain(category.id, byId)
  const definitions = await resolveCatalogExt(req.scope).listAttributeDefinitions({ category_id: chain })
  res.json({
    attributes: effectiveAttributes(chain, definitions as any).map((d: any) => ({
      key: d.key,
      label: d.label,
      type: d.type,
      unit: d.unit ?? null,
      options: d.options ?? null,
      is_required: d.is_required,
      is_filterable: d.is_filterable,
    })),
  })
}
