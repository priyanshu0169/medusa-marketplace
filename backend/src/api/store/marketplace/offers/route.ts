import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"

/** Variant → vendor mapping for the unified catalog (no internal pricing data). */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
  const { data: offers } = await query.graph({
    entity: "vendor_offer",
    fields: ["id", "vendor_sku", "active", "vendor.*", "product_variant.id"],
    filters: { active: true },
  })

  res.json({
    offers: (offers as any[])
      .filter((o) => o.product_variant && o.vendor?.status === "active")
      .map((o) => ({
        variant_id: o.product_variant.id,
        vendor_sku: o.vendor_sku,
        vendor: {
          id: o.vendor.id,
          code: o.vendor.code,
          name: o.vendor.name,
          integration_type: o.vendor.integration_type,
        },
      })),
  })
}
