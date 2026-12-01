import {
  createStep,
  createWorkflow,
  StepResponse,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { groupLinesByVendor } from "../../modules/marketplace/routing/group-by-vendor"
import { sumAllocations } from "../../modules/marketplace/pricing"
import { submitToVendor } from "../../modules/marketplace/routing/submit-to-vendor"
import {
  buildVendorRequest,
  loadOffersByVariantId,
  persistOutcome,
  refreshRoutingStatus,
  resolveMarketplace,
  resolveVendorAdapter,
  retrieveSuborderForSubmission,
} from "./utils"

type RouteOrderInput = { order_id: string }

/**
 * Step 1 — validate & snapshot: group the parent order's lines by vendor and
 * persist one suborder per vendor with price/fee snapshots. Idempotent: if the
 * order was already split, the existing suborders are returned unchanged.
 */
export const createVendorSubordersStep = createStep(
  "create-vendor-suborders",
  async ({ order_id }: RouteOrderInput, { container }) => {
    const marketplace = resolveMarketplace(container)

    const existing = await marketplace.listVendorSuborders({ order_id })
    if (existing.length) {
      return new StepResponse(
        { suborder_ids: existing.map((s) => s.id) },
        { created: false, order_id }
      )
    }

    const query = container.resolve(ContainerRegistrationKeys.QUERY)
    const {
      data: [order],
    } = await query.graph({
      entity: "order",
      fields: [
        "id",
        "display_id",
        "email",
        "customer_id",
        "currency_code",
        "metadata",
        "items.id",
        "items.variant_id",
        "items.product_title",
        "items.quantity",
        "items.unit_price",
      ],
      filters: { id: order_id },
    })
    if (!order) {
      throw new Error(`Order ${order_id} not found`)
    }

    const lines = (order.items ?? []).map((item: any) => ({
      lineItemId: item.id,
      variantId: item.variant_id,
      productTitle: item.product_title,
      quantity: Number(item.quantity),
      unitPrice: Number(item.unit_price),
    }))
    const offers = await loadOffersByVariantId(
      container,
      lines.map((l) => l.variantId)
    )
    const drafts = groupLinesByVendor(lines, offers)
    const totals = sumAllocations(drafts.map((d) => d.totals))
    const metadata = (order.metadata ?? {}) as Record<string, string>

    await marketplace.createMarketplaceOrders({
      order_id: order.id,
      // generated Query types declare display_id as a string scalar; it is numeric at runtime
      order_display_id: Number(order.display_id),
      customer_id: order.customer_id,
      buyer_email: order.email,
      channel: metadata.channel ?? null,
      tenant_slug: metadata.tenant ?? null,
      currency_code: order.currency_code,
      buyer_total: totals.lineTotal,
      vendor_payout_total: totals.vendorPayout,
      marketplace_fee_total: totals.marketplaceFee,
      routing_status: "pending",
    })

    const suborder_ids: string[] = []
    for (const draft of drafts) {
      const suborder = await marketplace.createVendorSuborders({
        order_id: order.id,
        vendor_id: draft.vendorId,
        reference: `SO-${order.display_id}-${draft.vendorCode.toUpperCase()}`,
        // Stable key: identical on every attempt for this (order, vendor) pair.
        idempotency_key: `${order.id}:${draft.vendorCode}`,
        status: "pending",
        currency_code: order.currency_code,
        subtotal: draft.totals.lineTotal,
        vendor_payout: draft.totals.vendorPayout,
        marketplace_fee: draft.totals.marketplaceFee,
      })
      await marketplace.createVendorSuborderItems(
        draft.lines.map((line) => ({
          suborder_id: suborder.id,
          line_item_id: line.lineItemId,
          product_title: line.productTitle,
          variant_id: line.variantId,
          vendor_offer_id: line.offerId,
          vendor_sku: line.vendorSku,
          quantity: line.quantity,
          unit_price: line.unitPrice,
          reference_price: line.referencePrice,
          commission_rate: line.commissionRate,
          line_total: line.lineTotal,
          vendor_payout: line.vendorPayout,
          marketplace_fee: line.marketplaceFee,
        }))
      )
      suborder_ids.push(suborder.id)
    }

    return new StepResponse({ suborder_ids }, { created: true, order_id })
  },
  async (compensation, { container }) => {
    if (!compensation?.created) {
      return
    }
    const marketplace = resolveMarketplace(container)
    const suborders = await marketplace.listVendorSuborders({ order_id: compensation.order_id })
    await marketplace.deleteVendorSuborders(suborders.map((s) => s.id))
    const mpOrders = await marketplace.listMarketplaceOrders({ order_id: compensation.order_id })
    await marketplace.deleteMarketplaceOrders(mpOrders.map((o) => o.id))
  }
)

/**
 * Step 2 — route: send every still-pending suborder through the adapter the
 * vendor registry names for that vendor. Vendors are independent: one
 * vendor's rejection or timeout never blocks the others. Not compensable —
 * an order placed at an external vendor can't be "un-sent" by a rollback.
 */
export const submitSubordersToVendorsStep = createStep(
  "submit-suborders-to-vendors",
  async ({ suborder_ids, order_id }: { suborder_ids: string[]; order_id: string }, { container }) => {
    const marketplace = resolveMarketplace(container)

    await Promise.all(
      suborder_ids.map(async (id) => {
        const suborder = await retrieveSuborderForSubmission(marketplace, id)
        // Only never-submitted suborders: a portal suborder stays pending after
        // delivery and must not be delivered twice.
        if (suborder.status !== "pending" || suborder.submissions.length) {
          return
        }
        let outcome
        try {
          const adapter = resolveVendorAdapter(container, suborder.vendor)
          outcome = await submitToVendor(adapter, buildVendorRequest(suborder))
        } catch (e) {
          // e.g. no adapter registered for this vendor's adapter_type
          outcome = {
            status: "needs_review" as const,
            message: (e as Error).message,
            attempts: [{ action: "submit" as const, outcome: "needs_review" as const, message: (e as Error).message }],
          }
        }
        await persistOutcome(marketplace, suborder, outcome)
      })
    )

    const routing_status = await refreshRoutingStatus(marketplace, order_id)
    return new StepResponse({ routing_status })
  }
)

export const routeOrderToVendorsWorkflow = createWorkflow(
  "route-order-to-vendors",
  (input: RouteOrderInput) => {
    const { suborder_ids } = createVendorSubordersStep(input)
    const result = submitSubordersToVendorsStep({ suborder_ids, order_id: input.order_id })
    return new WorkflowResponse(result)
  }
)
