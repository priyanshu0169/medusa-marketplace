import {
  createStep,
  createWorkflow,
  StepResponse,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk"
import { MedusaError, Modules } from "@medusajs/framework/utils"
import { mockExternalOrderId } from "../../modules/marketplace/adapters/base-mock-adapter"
import { VENDOR_PORTAL_ADAPTER } from "../../modules/marketplace/adapters/vendor-portal-adapter"
import { describeShortages, findShortages } from "../../modules/marketplace/routing/stock-check"
import { loadVariantStock, releaseReservations } from "./inventory"
import { persistOutcome, refreshRoutingStatus, resolveMarketplace } from "./utils"

export type VendorDecisionInput = {
  vendor_id: string
  suborder_id: string
  decision: "accept" | "reject"
  reason?: string
}

type SuborderForDecision = {
  id: string
  order_id: string
  status: string
  idempotency_key: string
  vendor: { id: string; adapter_type: string }
  items: Array<{ line_item_id: string; variant_id: string; vendor_sku: string; product_title: string; quantity: number }>
  submissions: unknown[]
}

/**
 * A portal vendor accepts or rejects its own pending suborder.
 *  - accept: only if every line is in stock; deducts stock and consumes the
 *    checkout reservation, then assigns a vendor order ID
 *  - reject: releases the checkout reservation and records the reason
 */
export const vendorDecideSuborderStep = createStep(
  "vendor-decide-suborder",
  async (input: VendorDecisionInput, { container }) => {
    const marketplace = resolveMarketplace(container)
    const [suborder] = (await marketplace.listVendorSuborders(
      { id: input.suborder_id },
      { relations: ["vendor", "items", "submissions"] }
    )) as unknown as SuborderForDecision[]

    // Another vendor's suborder looks exactly like a missing one.
    if (!suborder || suborder.vendor.id !== input.vendor_id) {
      throw new MedusaError(MedusaError.Types.NOT_FOUND, `Suborder ${input.suborder_id} not found`)
    }
    if (suborder.vendor.adapter_type !== VENDOR_PORTAL_ADAPTER) {
      throw new MedusaError(MedusaError.Types.NOT_ALLOWED, "This vendor's orders are handled by its integration")
    }
    if (suborder.status !== "pending") {
      throw new MedusaError(MedusaError.Types.NOT_ALLOWED, `Suborder is already ${suborder.status}`)
    }

    const lineItemIds = suborder.items.map((i) => i.line_item_id)
    const adjustments: Array<{ inventoryItemId: string; locationId: string; adjustment: number }> = []

    if (input.decision === "accept") {
      const stock = await loadVariantStock(container, suborder.items.map((i) => i.variant_id))
      const shortages = findShortages(
        suborder.items.map((i) => ({
          vendorSku: i.vendor_sku,
          productTitle: i.product_title,
          quantity: i.quantity,
          inStock: stock[i.variant_id]?.stocked ?? null,
        }))
      )
      if (shortages.length) {
        throw new MedusaError(
          MedusaError.Types.NOT_ALLOWED,
          `Not enough stock to accept (${describeShortages(shortages)}). Reject the order or update your stock.`
        )
      }
      for (const item of suborder.items) {
        const s = stock[item.variant_id]
        adjustments.push({ inventoryItemId: s.inventoryItemId, locationId: s.locationId, adjustment: -item.quantity })
      }
      // Release first so the stock decrement doesn't fall below reserved units.
      await releaseReservations(container, lineItemIds)
      await container.resolve(Modules.INVENTORY).adjustInventory(adjustments)
    } else {
      await releaseReservations(container, lineItemIds)
    }

    const accepted = input.decision === "accept"
    const message = accepted
      ? "Accepted by the vendor in the vendor portal."
      : `Rejected by the vendor: ${input.reason?.trim() || "no reason given"}`
    const externalOrderId = accepted ? mockExternalOrderId("VP", suborder.idempotency_key) : undefined

    await persistOutcome(marketplace, suborder, {
      status: accepted ? "accepted" : "rejected",
      externalOrderId,
      message,
      attempts: [{ action: "vendor_decision", outcome: accepted ? "accepted" : "rejected", externalOrderId, message }],
    })
    const routing_status = await refreshRoutingStatus(marketplace, suborder.order_id)

    return new StepResponse(
      { suborder_id: suborder.id, status: accepted ? "accepted" : "rejected", external_order_id: externalOrderId ?? null, routing_status },
      { adjustments }
    )
  },
  async (compensation, { container }) => {
    // Give the stock back if a later step fails. (Released reservations are
    // not recreated; acceptable for the PoC, noted in the README.)
    if (compensation?.adjustments.length) {
      await container
        .resolve(Modules.INVENTORY)
        .adjustInventory(compensation.adjustments.map((a) => ({ ...a, adjustment: -a.adjustment })))
    }
  }
)

export const vendorDecideSuborderWorkflow = createWorkflow(
  "vendor-decide-suborder",
  (input: VendorDecisionInput) => new WorkflowResponse(vendorDecideSuborderStep(input))
)
