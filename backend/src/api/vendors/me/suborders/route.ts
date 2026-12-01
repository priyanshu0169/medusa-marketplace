import { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { findShortages } from "../../../../modules/marketplace/routing/stock-check"
import { loadVariantStock } from "../../../../workflows/marketplace/inventory"
import { resolveMarketplace } from "../../../../workflows/marketplace/utils"

/**
 * The vendor's order inbox: only its own suborders, newest first, with the
 * ship-to address and current stock for each line so it can decide.
 */
export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const vendorId = req.auth_context.actor_id
  const suborders = await resolveMarketplace(req.scope).listVendorSuborders(
    { vendor_id: vendorId },
    { relations: ["items"], order: { created_at: "DESC" }, take: 100 }
  )

  const orderIds = [...new Set(suborders.map((s) => s.order_id))]
  const { data: orders } = orderIds.length
    ? await req.scope.resolve(ContainerRegistrationKeys.QUERY).graph({
        entity: "order",
        fields: [
          "id",
          "display_id",
          "created_at",
          "shipping_address.first_name",
          "shipping_address.last_name",
          "shipping_address.company",
          "shipping_address.address_1",
          "shipping_address.city",
          "shipping_address.province",
          "shipping_address.postal_code",
        ],
        filters: { id: orderIds },
      })
    : { data: [] }
  const orderById = new Map((orders as any[]).map((o) => [o.id, o]))
  const stock = await loadVariantStock(req.scope, [...new Set(suborders.flatMap((s) => s.items.map((i) => i.variant_id)))])

  res.json({
    suborders: suborders.map((s) => {
      const order = orderById.get(s.order_id)
      const items = s.items.map((i) => ({
        product_title: i.product_title,
        vendor_sku: i.vendor_sku,
        quantity: i.quantity,
        vendor_payout: Number(i.vendor_payout),
        in_stock: stock[i.variant_id]?.stocked ?? null,
      }))
      const shortages = findShortages(
        items.map((i) => ({ vendorSku: i.vendor_sku, productTitle: i.product_title, quantity: i.quantity, inStock: i.in_stock }))
      )
      return {
        id: s.id,
        reference: s.reference,
        status: s.status,
        status_message: s.status_message,
        external_order_id: s.external_order_id,
        created_at: s.created_at,
        vendor_payout: Number(s.vendor_payout),
        currency_code: s.currency_code,
        order_display_id: order?.display_id ?? null,
        ship_to: order?.shipping_address ?? null,
        items,
        can_accept: s.status === "pending" && shortages.length === 0,
        shortages: shortages.map((x) => ({ vendor_sku: x.vendorSku, ordered: x.quantity, in_stock: x.inStock ?? 0 })),
      }
    }),
  })
}
