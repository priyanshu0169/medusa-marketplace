import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { retryVendorSuborderWorkflow } from "../../../../../../workflows/marketplace/retry-vendor-suborder"

export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const { result } = await retryVendorSuborderWorkflow(req.scope).run({
    input: { suborder_id: req.params.id },
  })
  res.json(result)
}
