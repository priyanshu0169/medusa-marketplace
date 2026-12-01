import { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { resolveMarketplace } from "../../../../workflows/marketplace/utils"

/** Buyer order history: the authenticated customer's parent orders. */
export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const marketplace = resolveMarketplace(req.scope)
  const orders = await marketplace.listMarketplaceOrders(
    { customer_id: req.auth_context.actor_id },
    { order: { created_at: "DESC" }, take: 50 }
  )
  const suborders = orders.length
    ? await marketplace.listVendorSuborders(
        { order_id: orders.map((o) => o.order_id) },
        { relations: ["vendor"] }
      )
    : []

  res.json({
    orders: orders.map((o) => ({
      order_id: o.order_id,
      display_id: o.order_display_id,
      created_at: o.created_at,
      channel: o.channel,
      tenant_slug: o.tenant_slug,
      currency_code: o.currency_code,
      buyer_total: Number(o.buyer_total),
      routing_status: o.routing_status,
      suborders: suborders
        .filter((s) => s.order_id === o.order_id)
        .map((s) => ({ reference: s.reference, vendor_name: s.vendor.name, status: s.status })),
    })),
  })
}
