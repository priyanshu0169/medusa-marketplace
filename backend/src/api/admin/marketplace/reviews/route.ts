import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { resolveEngagement, reviewView } from "../../../../modules/engagement/helpers"

/** Reviews for moderation, newest first, optionally by `?status=published|hidden`, with product and customer. */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const status = String(req.query.status ?? "")
  const filters = status === "published" || status === "hidden" ? { status: status as "published" | "hidden" } : {}
  const reviews = await resolveEngagement(req.scope).listReviews(filters, { order: { created_at: "DESC" }, take: 200 })
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
  const productIds = [...new Set(reviews.map((r) => r.product_id))]
  const customerIds = [...new Set(reviews.map((r) => r.customer_id))]
  const [{ data: products }, { data: customers }] = await Promise.all([
    productIds.length ? query.graph({ entity: "product", fields: ["id", "title", "handle", "thumbnail"], filters: { id: productIds } }) : { data: [] as any[] },
    customerIds.length ? query.graph({ entity: "customer", fields: ["id", "email"], filters: { id: customerIds } }) : { data: [] as any[] },
  ])
  const productById = new Map<string, any>(products.map((p: any) => [p.id, p] as const))
  const customerById = new Map<string, any>(customers.map((c: any) => [c.id, c] as const))
  res.json({
    reviews: reviews.map((r) => ({
      ...reviewView(r),
      status: r.status,
      product: productById.get(r.product_id) ?? null,
      customer_email: customerById.get(r.customer_id)?.email ?? null,
    })),
  })
}
