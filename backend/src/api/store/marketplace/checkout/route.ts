import { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys, MedusaError } from "@medusajs/framework/utils"
import {
  addShippingMethodToCartWorkflow,
  completeCartWorkflow,
  createPaymentCollectionForCartWorkflow,
  createPaymentSessionsWorkflow,
  listShippingOptionsForCartWorkflow,
} from "@medusajs/medusa/core-flows"
import {
  groupLinesByVendor,
  UnroutableLineError,
} from "../../../../modules/marketplace/routing/group-by-vendor"
import { allowedPaymentMethods, PAYMENT_METHOD_LABELS } from "../../../../modules/marketplace/checkout-rules"
import { paypalAvailable } from "../../../../modules/paypal/availability"
import { routeOrderToVendorsWorkflow } from "../../../../workflows/marketplace/route-order-to-vendors"
import { loadOffersByVariantId } from "../../../../workflows/marketplace/utils"
import { isVerifiedBusiness } from "../../../../workflows/marketplace/verified-business"
import { loadMarketplaceOrderView } from "../../../utils/marketplace-order-view"
import { CheckoutBody } from "../validators"

// Medusa's built-in "system" provider backs "Pay by invoice": authorizes without moving money.
const INVOICE_PAYMENT_PROVIDER = "pp_system_default"
// src/modules/paypal (sandbox only), registered in medusa-config.ts with id "paypal".
const PAYPAL_PAYMENT_PROVIDER = "pp_paypal_paypal"
// src/modules/cod: cash on delivery, authorise-only at checkout.
const COD_PAYMENT_PROVIDER = "pp_cod_cod"
const PROVIDER_BY_METHOD = { invoice: INVOICE_PAYMENT_PROVIDER, cod: COD_PAYMENT_PROVIDER, paypal: PAYPAL_PAYMENT_PROVIDER } as const

/**
 * Simulated marketplace checkout:
 *   validate cart → (shipping + payment session: PayPal sandbox or invoice) → native completeCart →
 *   parent order → split by vendor → route via adapters → buyer order view.
 * Prices are never taken from the client: cart lines are priced by Medusa.
 */
export async function POST(req: AuthenticatedMedusaRequest<CheckoutBody>, res: MedusaResponse) {
  const { cart_id, payment } = req.validatedBody
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)

  const {
    data: [cart],
  } = await query.graph({
    entity: "cart",
    fields: [
      "id",
      "customer_id",
      "completed_at",
      "sales_channel_id",
      "region.payment_providers.id",
      "shipping_address.country_code",
      "items.id",
      "items.variant_id",
      "items.product_title",
      "items.quantity",
      "items.unit_price",
      "shipping_methods.id",
      "payment_collection.id",
      "payment_collection.payment_sessions.id",
      "payment_collection.payment_sessions.provider_id",
    ],
    filters: { id: cart_id },
  })

  if (!cart || cart.customer_id !== req.auth_context.actor_id) {
    throw new MedusaError(MedusaError.Types.NOT_FOUND, `Cart ${cart_id} not found`)
  }
  if (cart.completed_at) {
    throw new MedusaError(MedusaError.Types.NOT_ALLOWED, "Cart is already completed")
  }
  if (!cart.items?.length) {
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "Cart is empty")
  }
  if (!cart.shipping_address?.country_code) {
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "Cart needs a shipping address")
  }

  // Validate every line is routable BEFORE an order is created.
  const lines = cart.items.map((item: any) => ({
    lineItemId: item.id,
    variantId: item.variant_id,
    productTitle: item.product_title,
    quantity: Number(item.quantity),
    unitPrice: Number(item.unit_price),
  }))
  try {
    groupLinesByVendor(lines, await loadOffersByVariantId(req.scope, lines.map((l) => l.variantId)))
  } catch (e) {
    if (e instanceof UnroutableLineError) {
      throw new MedusaError(MedusaError.Types.INVALID_DATA, e.message)
    }
    throw e
  }

  // Payment methods are decided here, before anything is added to the cart: the Business channel only for verified
  // businesses, invoice only there, COD and PayPal only where the cart's region offers them, PayPal only when it can
  // be verified with PayPal. The storefront hiding an option is not enough.
  const method = payment?.method ?? "invoice"
  const {
    data: [salesChannel],
  } = cart.sales_channel_id
    ? await query.graph({ entity: "sales_channel", fields: ["metadata"], filters: { id: cart.sales_channel_id } })
    : { data: [] as any[] }
  const channel = (salesChannel?.metadata as any)?.marketplace_channel as string | undefined
  const verifiedBusiness = channel === "business" && (await isVerifiedBusiness(req.scope, cart.customer_id))
  if (channel === "business" && !verifiedBusiness) {
    throw new MedusaError(
      MedusaError.Types.NOT_ALLOWED,
      "The Business channel is for verified business customers. Apply for verification in your account.",
      "business_verification_required"
    )
  }
  const regionProviders = new Set<string>(((cart as any).region?.payment_providers ?? []).map((p: any) => p.id))
  const allowed = allowedPaymentMethods({
    channel,
    paypalAvailable: paypalAvailable() && regionProviders.has(PAYPAL_PAYMENT_PROVIDER),
    codAvailable: regionProviders.has(COD_PAYMENT_PROVIDER),
    verifiedBusiness,
  })
  if (!allowed.includes(method)) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      `${PAYMENT_METHOD_LABELS[method]} is not available for this cart`,
      "payment_method_not_allowed"
    )
  }

  if (!cart.shipping_methods?.length) {
    const { result: options } = await listShippingOptionsForCartWorkflow(req.scope).run({
      input: { cart_id, is_return: false },
    })
    if (!options?.length) {
      throw new MedusaError(MedusaError.Types.NOT_ALLOWED, "No shipping option available for this cart")
    }
    await addShippingMethodToCartWorkflow(req.scope).run({
      input: { cart_id, options: [{ id: options[0].id }] },
    })
  }

  let paymentCollectionId = cart.payment_collection?.id
  if (!paymentCollectionId) {
    await createPaymentCollectionForCartWorkflow(req.scope).run({ input: { cart_id } })
    const {
      data: [refreshed],
    } = await query.graph({
      entity: "cart",
      fields: ["payment_collection.id"],
      filters: { id: cart_id },
    })
    paymentCollectionId = refreshed.payment_collection!.id
  }
  if (payment?.method === "paypal") {
    // Always a fresh session: it carries this PayPal order, and replaces any earlier attempt. The cart id is
    // added here, on the server; the provider accepts the payment only if PayPal's order names this cart.
    await createPaymentSessionsWorkflow(req.scope).run({
      input: {
        payment_collection_id: paymentCollectionId!,
        provider_id: PAYPAL_PAYMENT_PROVIDER,
        data: { paypal_order_id: payment.paypal_order_id, expected_cart_id: cart_id },
      },
    })
  } else if (!cart.payment_collection?.payment_sessions?.some((s: any) => s.provider_id === PROVIDER_BY_METHOD[method])) {
    // Invoice and COD sessions carry no client data.
    await createPaymentSessionsWorkflow(req.scope).run({
      input: { payment_collection_id: paymentCollectionId!, provider_id: PROVIDER_BY_METHOD[method] },
    })
  }

  const { result: order } = await completeCartWorkflow(req.scope).run({ input: { id: cart_id } })

  await routeOrderToVendorsWorkflow(req.scope).run({ input: { order_id: order.id } })

  res.json(await loadMarketplaceOrderView(req.scope, order.id))
}
