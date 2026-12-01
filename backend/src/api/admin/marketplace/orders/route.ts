import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { loadMarketplaceOrderView } from "../../../utils/marketplace-order-view"
import { resolveMarketplace } from "../../../../workflows/marketplace/utils"

/** Recent parent orders with their vendor suborders and submission audit logs. */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const marketplace = resolveMarketplace(req.scope)
  const mpOrders = await marketplace.listMarketplaceOrders(
    {},
    { order: { created_at: "DESC" }, take: Number(req.query.limit ?? 20) }
  )
  const orders = await Promise.all(
    mpOrders.map((o) => loadMarketplaceOrderView(req.scope, o.order_id, { internal: true }))
  )
  res.json({ orders })
}
