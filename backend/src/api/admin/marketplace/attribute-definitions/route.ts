import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError, Modules } from "@medusajs/framework/utils"
import { definitionError, findKeyConflict } from "../../../../modules/catalog-ext/rules/attributes"
import { MarketplaceConflict } from "../../../../workflows/marketplace/business-verification"
import { resolveCatalogExt } from "../../../../workflows/marketplace/catalog-taxonomy"
import { withConflicts } from "../../../utils/conflict"
import { CreateAttributeDefinitionBody } from "../catalog-validators"

/** Definitions, optionally of one category (?category_id=), by sort and key. */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const categoryId = typeof req.query.category_id === "string" ? req.query.category_id : undefined
  const definitions = await resolveCatalogExt(req.scope).listAttributeDefinitions(categoryId ? { category_id: categoryId } : {}, {
    order: { sort: "ASC", key: "ASC" },
    take: 5000,
  })
  res.json({ attribute_definitions: definitions })
}

/** A key may be defined once on a root-to-leaf path: not on an ancestor, the category itself or a descendant. */
export const POST = withConflicts(async (req: MedusaRequest<CreateAttributeDefinitionBody>, res: MedusaResponse) => {
  const body = req.validatedBody
  const shapeError = definitionError(body)
  if (shapeError) throw new MedusaError(MedusaError.Types.INVALID_DATA, shapeError)

  const productModule = req.scope.resolve(Modules.PRODUCT)
  const categories = await productModule.listProductCategories({}, { select: ["id", "parent_category_id"], take: 5000 })
  if (!categories.some((c) => c.id === body.category_id)) {
    throw new MedusaError(MedusaError.Types.NOT_FOUND, `Category ${body.category_id} not found`)
  }
  const catalogExt = resolveCatalogExt(req.scope)
  const clash = findKeyConflict(
    body.category_id,
    body.key,
    categories.map((c) => ({ id: c.id, parent_category_id: c.parent_category_id ?? null })),
    (await catalogExt.listAttributeDefinitions({ key: body.key })) as any
  )
  if (clash) {
    throw new MarketplaceConflict(`${body.key} is already defined on a related category`, "attribute_key_exists")
  }
  const definition = await catalogExt.createAttributeDefinitions({
    ...body,
    options: body.type === "enum" ? body.options ?? [] : null,
  } as any)
  res.status(201).json({ attribute_definition: definition })
})
