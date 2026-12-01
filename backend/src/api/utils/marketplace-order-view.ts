import { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, MedusaError } from "@medusajs/framework/utils"
import { toCents } from "../../modules/marketplace/pricing"
import { resolveMarketplace } from "../../workflows/marketplace/utils"

const ORDER_FIELDS = [
  "id",
  "display_id",
  "email",
  "customer_id",
  "created_at",
  "currency_code",
  "status",
  "total",
  "item_total",
  "shipping_total",
  "tax_total",
  "metadata",
  // Suborder items snapshot the product title but not the variant; it comes from the native lines.
  "items.id",
  "items.variant_title",
  "payment_collections.status",
  "payment_collections.payments.provider_id",
  "payment_collections.payments.data",
  "payment_collections.payments.captured_at",
]

const num = (v: unknown) => Number(v ?? 0)

/** Payment as shown to the buyer: method, status and the PayPal references (no other provider data). */
function paymentSummary(collection: any) {
  const payment = collection?.payments?.[0]
  const data = payment?.data ?? {}
  const paypal = payment?.provider_id === "pp_paypal_paypal"
  return {
    provider_id: payment?.provider_id ?? null,
    status: collection?.status ?? null,
    method: paypal ? "paypal" : payment?.provider_id === "pp_cod_cod" ? "cod" : payment ? "invoice" : null,
    captured_at: payment?.captured_at ?? null,
    paypal: paypal
      ? {
          order_id: data.paypal_order_id ?? null,
          capture_id: data.paypal_capture_id ?? null,
          payer_email: data.payer_email ?? null,
          verified_with_paypal: Boolean(data.verified_with_paypal),
          environment: "sandbox",
        }
      : null,
    simulated: true,
  }
}

/**
 * Consolidated view of a parent order and its vendor suborders.
 * The buyer view (default) carries only what the shopper paid and the package statuses. `internal: true`
 * (admin only) adds the marketplace economics (reference prices, commission rates, vendor payouts,
 * marketplace fees, reconciliation), adapter types, idempotency keys and the submission audit log.
 */
export async function loadMarketplaceOrderView(
  container: MedusaContainer,
  orderId: string,
  { internal = false }: { internal?: boolean } = {}
) {
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const marketplace = resolveMarketplace(container)

  const {
    data: [order],
  } = await query.graph({ entity: "order", fields: ORDER_FIELDS, filters: { id: orderId } })
  if (!order) {
    throw new MedusaError(MedusaError.Types.NOT_FOUND, `Order ${orderId} not found`)
  }

  const [mpOrder] = await marketplace.listMarketplaceOrders({ order_id: orderId })
  const suborders = await marketplace.listVendorSuborders(
    { order_id: orderId },
    { relations: ["vendor", "items", ...(internal ? ["submissions"] : [])], order: { reference: "ASC" } }
  )

  const sumVendor = suborders.reduce((a, s) => a + toCents(num(s.vendor_payout)), 0)
  const sumFee = suborders.reduce((a, s) => a + toCents(num(s.marketplace_fee)), 0)
  const sumSub = suborders.reduce((a, s) => a + toCents(num(s.subtotal)), 0)
  const itemTotalCents = toCents(num(order.item_total))
  const variantTitleByLine = new Map<string, string | null>(
    ((order as any).items ?? []).map((i: any) => [i.id, i.variant_title ?? null])
  )

  return {
    order: {
      id: order.id,
      display_id: order.display_id,
      email: order.email,
      created_at: order.created_at,
      currency_code: order.currency_code,
      status: order.status,
      item_total: num(order.item_total),
      shipping_total: num(order.shipping_total),
      tax_total: num(order.tax_total),
      total: num(order.total),
      payment: paymentSummary((order as any).payment_collections?.[0]),
    },
    marketplace: mpOrder
      ? {
          id: mpOrder.id,
          routing_status: mpOrder.routing_status,
          channel: mpOrder.channel,
          tenant_slug: mpOrder.tenant_slug,
          buyer_total: num(mpOrder.buyer_total),
          ...(internal
            ? {
                vendor_payout_total: num(mpOrder.vendor_payout_total),
                marketplace_fee_total: num(mpOrder.marketplace_fee_total),
              }
            : {}),
        }
      : null,
    ...(internal
      ? {
          reconciliation: {
            // vendor payouts + marketplace fees must equal the buyer's item total
            item_total: itemTotalCents / 100,
            suborder_subtotals: sumSub / 100,
            vendor_payouts: sumVendor / 100,
            marketplace_fees: sumFee / 100,
            reconciles: sumSub === itemTotalCents && sumVendor + sumFee === itemTotalCents,
          },
        }
      : {}),
    suborders: suborders.map((s: any) => ({
      id: s.id,
      reference: s.reference,
      status: s.status,
      status_message: s.status_message,
      external_order_id: s.external_order_id,
      // When the status last changed: the seller's decision for accepted or rejected packages (tracking timeline).
      updated_at: s.updated_at,
      subtotal: num(s.subtotal),
      ...(internal ? { vendor_payout: num(s.vendor_payout), marketplace_fee: num(s.marketplace_fee) } : {}),
      vendor: {
        id: s.vendor.id,
        code: s.vendor.code,
        name: s.vendor.name,
        integration_type: s.vendor.integration_type,
        ...(internal ? { adapter_type: s.vendor.adapter_type } : {}),
      },
      items: s.items.map((i: any) => ({
        product_title: i.product_title,
        variant_title: variantTitleByLine.get(i.line_item_id) ?? null,
        vendor_sku: i.vendor_sku,
        quantity: i.quantity,
        unit_price: num(i.unit_price),
        line_total: num(i.line_total),
        ...(internal
          ? {
              reference_price: num(i.reference_price),
              commission_rate: i.commission_rate,
              vendor_payout: num(i.vendor_payout),
              marketplace_fee: num(i.marketplace_fee),
            }
          : {}),
      })),
      ...(internal
        ? {
            idempotency_key: s.idempotency_key,
            submissions: [...s.submissions]
              .sort((a: any, b: any) => a.attempt - b.attempt)
              .map((sub: any) => ({
                attempt: sub.attempt,
                action: sub.action,
                outcome: sub.outcome,
                external_order_id: sub.external_order_id,
                message: sub.message,
                request_payload: sub.request_payload,
                created_at: sub.created_at,
              })),
          }
        : {}),
    })),
  }
}
