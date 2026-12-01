import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MOCK_VENDOR_MODULE } from "../../../../modules/mock-vendor"
import MockVendorModuleService from "../../../../modules/mock-vendor/service"

/**
 * What the simulated vendor systems actually received. Used in the demo to
 * show a retry after a timeout did not create a second order at the vendor.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const mockVendors = req.scope.resolve<MockVendorModuleService>(MOCK_VENDOR_MODULE)
  const orders = await mockVendors.listMockVendorOrders(
    {},
    { order: { created_at: "DESC" }, take: 100 }
  )
  res.json({ orders })
}
