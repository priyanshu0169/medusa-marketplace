import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { MODERATION_STATUSES } from "../../../../../modules/catalog-ext/rules/moderation"
import { resolveCatalogExt } from "../../../../../workflows/marketplace/catalog-taxonomy"

/** Moderation queue: records (optionally ?status=), oldest submission first, with product title, vendor and category. */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const status = String(req.query.status ?? "")
  const filters = (MODERATION_STATUSES as readonly string[]).includes(status) ? { status: status as any } : {}
  const records = await resolveCatalogExt(req.scope).listProductModerations(filters, {
    order: { submitted_at: "ASC", created_at: "ASC" },
    take: 1000,
  })
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
  const { data: products } = records.length
    ? await query.graph({
        entity: "product",
        fields: ["id", "title", "handle", "status", "thumbnail", "categories.name", "brand.name", "vendor.id", "vendor.name", "vendor.code"],
        filters: { id: records.map((r) => r.product_id) },
      })
    : { data: [] as any[] }
  const byId = new Map<string, any>(products.map((p: any) => [p.id, p] as const))
  res.json({
    moderation: records.map((r) => {
      const p = byId.get(r.product_id)
      return {
        id: r.id,
        product_id: r.product_id,
        status: r.status,
        reason: r.reason,
        submitted_at: r.submitted_at,
        reviewed_at: r.reviewed_at,
        product: p
          ? {
              title: p.title,
              handle: p.handle,
              status: p.status,
              thumbnail: p.thumbnail,
              category: p.categories?.[0]?.name ?? null,
              brand: p.brand?.name ?? null,
            }
          : null,
        vendor: p?.vendor ? { id: p.vendor.id, name: p.vendor.name, code: p.vendor.code } : null,
      }
    }),
  })
}
