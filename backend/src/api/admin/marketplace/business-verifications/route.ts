import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { verificationView } from "../../../../workflows/marketplace/business-verification"
import { resolveMarketplace } from "../../../../workflows/marketplace/utils"

const STATUSES = ["pending", "approved", "rejected"]

/** Applications, newest first, optionally filtered by ?status=, with the customer's name and email. */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const status = String(req.query.status ?? "")
  const filters = STATUSES.includes(status) ? { status: status as any } : {}
  const records = await resolveMarketplace(req.scope).listBusinessVerifications(filters, {
    order: { created_at: "DESC" },
    take: 500,
  })
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
  const ids = [...new Set(records.map((r) => r.customer_id))]
  const { data: customers } = ids.length
    ? await query.graph({
        entity: "customer",
        fields: ["id", "email", "first_name", "last_name", "company_name"],
        filters: { id: ids },
      })
    : { data: [] as any[] }
  const byId = new Map<string, any>(customers.map((c: any) => [c.id, c] as const))
  res.json({
    business_verifications: records.map((r) => {
      const c: any = byId.get(r.customer_id)
      return {
        ...verificationView(r),
        reviewed_by: r.reviewed_by ?? null,
        customer: c
          ? {
              email: c.email,
              name: [c.first_name, c.last_name].filter(Boolean).join(" ") || null,
              company_name: c.company_name ?? null,
            }
          : null,
      }
    }),
  })
}
