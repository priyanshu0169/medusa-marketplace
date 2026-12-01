import { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys, MedusaError } from "@medusajs/framework/utils"
import {
  groupLinesByVendor,
  UnroutableLineError,
} from "../../../../../../modules/marketplace/routing/group-by-vendor"
import { loadOffersByVariantId } from "../../../../../../workflows/marketplace/utils"

/**
 * Server-calculated preview of how the cart will split into vendor suborders, and which lines can't be
 * routed. Shopper-facing: it carries what the buyer pays per line, never vendor payouts or marketplace fees
 * (those stay in the admin order view).
 */
export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
  const {
    data: [cart],
  } = await query.graph({
    entity: "cart",
    fields: [
      "id",
      "customer_id",
      "currency_code",
      "items.id",
      "items.variant_id",
      "items.product_title",
      "items.quantity",
      "items.unit_price",
    ],
    filters: { id: req.params.id },
  })
  if (!cart || cart.customer_id !== req.auth_context.actor_id) {
    throw new MedusaError(MedusaError.Types.NOT_FOUND, `Cart ${req.params.id} not found`)
  }

  const lines = (cart.items ?? []).map((item: any) => ({
    lineItemId: item.id,
    variantId: item.variant_id,
    productTitle: item.product_title,
    quantity: Number(item.quantity),
    unitPrice: Number(item.unit_price),
  }))

  try {
    const groups = groupLinesByVendor(
      lines,
      await loadOffersByVariantId(req.scope, lines.map((l) => l.variantId))
    )
    res.json({
      currency_code: cart.currency_code,
      groups: groups.map((g) => ({
        vendor_code: g.vendorCode,
        vendor_name: g.vendorName,
        lines: g.lines.map((l) => ({
          line_item_id: l.lineItemId,
          product_title: l.productTitle,
          vendor_sku: l.vendorSku,
          quantity: l.quantity,
          unit_price: l.unitPrice,
          line_total: l.lineTotal,
        })),
      })),
      problems: [],
    })
  } catch (e) {
    if (!(e instanceof UnroutableLineError)) {
      throw e
    }
    res.json({ currency_code: cart.currency_code, groups: [], problems: e.problems })
  }
}
