import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { resolveMarketplace } from "../../../../workflows/marketplace/utils"

export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const marketplace = resolveMarketplace(req.scope)
  res.json({ tenants: await marketplace.listTenantConfigs({}, { order: { name: "ASC" } }) })
}
