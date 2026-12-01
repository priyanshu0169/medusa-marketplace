import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { definitionError } from "../../../../../modules/catalog-ext/rules/attributes"
import { MarketplaceConflict } from "../../../../../workflows/marketplace/business-verification"
import { resolveCatalogExt } from "../../../../../workflows/marketplace/catalog-taxonomy"
import { withConflicts } from "../../../../utils/conflict"
import { UpdateAttributeDefinitionBody } from "../../catalog-validators"

async function load(req: MedusaRequest) {
  const [definition] = await resolveCatalogExt(req.scope).listAttributeDefinitions({ id: req.params.id })
  if (!definition) throw new MedusaError(MedusaError.Types.NOT_FOUND, `Attribute definition ${req.params.id} not found`)
  return definition
}

/** Label, unit, options and flags. Existing values stay as they are; they are re-validated on the next edit. */
export async function POST(req: MedusaRequest<UpdateAttributeDefinitionBody>, res: MedusaResponse) {
  const definition = await load(req)
  const body = req.validatedBody
  const shapeError = definitionError({ key: definition.key, type: definition.type, options: body.options ?? (definition.options as any) })
  if (shapeError) throw new MedusaError(MedusaError.Types.INVALID_DATA, shapeError)
  const updated = await resolveCatalogExt(req.scope).updateAttributeDefinitions({ id: definition.id, ...body } as any)
  res.json({ attribute_definition: updated })
}

/** Only a definition no product uses can be deleted. */
export const DELETE = withConflicts(async (req: MedusaRequest, res: MedusaResponse) => {
  const definition = await load(req)
  const catalogExt = resolveCatalogExt(req.scope)
  const [, count] = await catalogExt.listAndCountProductAttributeValues({ attribute_definition_id: definition.id }, { take: 1 })
  if (count) throw new MarketplaceConflict(`${count} products use ${definition.key}`, "attribute_in_use")
  await catalogExt.deleteAttributeDefinitions(definition.id)
  res.json({ id: definition.id, deleted: true })
})
