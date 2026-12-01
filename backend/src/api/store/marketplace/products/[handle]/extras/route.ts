import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys, MedusaError, Modules, ProductStatus } from "@medusajs/framework/utils"
import { attributeValue, categoryChain } from "../../../../../../modules/catalog-ext/rules/attributes"
import { resolveCatalogExt } from "../../../../../../workflows/marketplace/catalog-taxonomy"
import { requestChannelIds } from "../../../catalog-helpers"

/**
 * Marketplace data Medusa's product doesn't carry: brand, selling vendor, category path and specifications.
 * Only for approved (published) products in the request's channel whose vendor is active; otherwise 404.
 * No economics: commission, payout and reference price never appear here.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const channelIds = requestChannelIds(req)
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
  const { data } = await query.graph({
    entity: "product",
    fields: ["id", "status", "sales_channels.id", "categories.id", "brand.name", "brand.slug", "brand.is_active", "vendor.name", "vendor.code", "vendor.status"],
    filters: { handle: req.params.handle },
  })
  const product: any = data[0]
  const visible =
    product &&
    product.status === ProductStatus.PUBLISHED &&
    (product.sales_channels ?? []).some((s: any) => channelIds.includes(s.id)) &&
    (!product.vendor || product.vendor.status === "active")
  if (!visible) throw new MedusaError(MedusaError.Types.NOT_FOUND, `Product ${req.params.handle} not found`)

  const categories = await req.scope.resolve(Modules.PRODUCT).listProductCategories(
    {},
    { select: ["id", "name", "handle", "parent_category_id"], take: 5000 }
  )
  const byId = new Map(categories.map((c) => [c.id, c]))
  const chain = product.categories?.[0]
    ? categoryChain(product.categories[0].id, new Map(categories.map((c) => [c.id, { id: c.id, parent_category_id: c.parent_category_id ?? null }])))
    : []

  const catalogExt = resolveCatalogExt(req.scope)
  const values = await catalogExt.listProductAttributeValues({ product_id: product.id })
  const definitions = values.length ? await catalogExt.listAttributeDefinitions({ id: values.map((v) => v.attribute_definition_id) }) : []
  const depth = new Map(chain.map((id, i) => [id, chain.length - i]))
  const defById = new Map(definitions.map((d) => [d.id, d]))
  const specifications = values
    .map((v) => ({ v, d: defById.get(v.attribute_definition_id) }))
    .filter((x): x is { v: any; d: any } => Boolean(x.d))
    .sort((a, b) => (depth.get(a.d.category_id) ?? 0) - (depth.get(b.d.category_id) ?? 0) || a.d.sort - b.d.sort || a.d.key.localeCompare(b.d.key))
    .map(({ v, d }) => ({ key: d.key, label: d.label, value: attributeValue(v), unit: d.unit ?? null }))

  res.json({
    brand: product.brand?.is_active ? { name: product.brand.name, slug: product.brand.slug } : null,
    vendor: product.vendor ? { name: product.vendor.name, code: product.vendor.code } : null,
    category_path: [...chain].reverse().map((id) => {
      const c = byId.get(id)!
      return { name: c.name, handle: c.handle }
    }),
    specifications,
  })
}
