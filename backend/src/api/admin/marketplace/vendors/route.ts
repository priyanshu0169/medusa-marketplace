import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { vendorAdapterRegistry } from "../../../../modules/marketplace/adapters/registry"
import { resolveMarketplace } from "../../../../workflows/marketplace/utils"
import { loadVendorCatalog } from "../../../../workflows/marketplace/vendor-catalog"

/**
 * Vendor registry and onboarding queue: status, integration type, whether the
 * adapter is registered, contact details and each vendor's products.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const marketplace = resolveMarketplace(req.scope)
  const vendors = await marketplace.listVendors({}, { order: { created_at: "ASC" } })
  const catalog = await loadVendorCatalog(req.scope, vendors.map((v) => v.id))

  res.json({
    registered_adapter_types: vendorAdapterRegistry.types(),
    vendors: vendors.map((v) => ({
      id: v.id,
      code: v.code,
      name: v.name,
      status: v.status,
      integration_type: v.integration_type,
      adapter_type: v.adapter_type,
      adapter_registered: vendorAdapterRegistry.has(v.adapter_type),
      supported_capabilities: v.supported_capabilities,
      commission_rate: v.commission_rate,
      adapter_config: v.adapter_config,
      contact_name: v.contact_name,
      email: v.email,
      phone: v.phone,
      description: v.description,
      review_note: v.review_note,
      reviewed_at: v.reviewed_at,
      created_at: v.created_at,
      offer_count: catalog[v.id].length,
      products: catalog[v.id],
    })),
  })
}
