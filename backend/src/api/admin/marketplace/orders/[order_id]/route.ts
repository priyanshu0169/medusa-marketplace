import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { loadMarketplaceOrderView } from "../../../../utils/marketplace-order-view"

export async function GET(req: MedusaRequest, res: MedusaResponse) {
  res.json(await loadMarketplaceOrderView(req.scope, req.params.order_id, { internal: true }))
}
