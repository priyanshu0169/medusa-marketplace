import { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { MARKETPLACE_MODULE } from "../../modules/marketplace"
import MarketplaceModuleService from "../../modules/marketplace/service"
import { MOCK_VENDOR_MODULE } from "../../modules/mock-vendor"
import MockVendorModuleService from "../../modules/mock-vendor/service"
import { vendorAdapterRegistry } from "../../modules/marketplace/adapters/registry"
import { VendorAdapter, VendorOrderRequest } from "../../modules/marketplace/adapters/types"
import { OfferInfo } from "../../modules/marketplace/routing/group-by-vendor"
import { deriveRoutingStatus } from "../../modules/marketplace/routing/routing-status"
import { SubmissionOutcome } from "../../modules/marketplace/routing/submit-to-vendor"

export const resolveMarketplace = (container: MedusaContainer) =>
  container.resolve<MarketplaceModuleService>(MARKETPLACE_MODULE)

/** Vendor offer + vendor for each variant, via the product_variant ↔ vendor_offer link. */
export async function loadOffersByVariantId(
  container: MedusaContainer,
  variantIds: string[]
): Promise<Record<string, OfferInfo | undefined>> {
  if (!variantIds.length) {
    return {}
  }
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const { data: variants } = await query.graph({
    entity: "product_variant",
    fields: ["id", "vendor_offer.*", "vendor_offer.vendor.*"],
    filters: { id: variantIds },
  })

  const result: Record<string, OfferInfo | undefined> = {}
  for (const variant of variants as any[]) {
    const offer = variant.vendor_offer
    if (!offer?.vendor) {
      continue
    }
    result[variant.id] = {
      offerId: offer.id,
      vendorId: offer.vendor.id,
      vendorCode: offer.vendor.code,
      vendorName: offer.vendor.name,
      vendorStatus: offer.vendor.status,
      vendorSku: offer.vendor_sku,
      referencePrice: Number(offer.reference_price),
      commissionRate: Number(offer.vendor.commission_rate),
      offerActive: offer.active,
    }
  }
  return result
}

type SuborderWithRelations = {
  id: string
  order_id: string
  idempotency_key: string
  vendor: { id: string; adapter_type: string; adapter_config: Record<string, unknown> | null }
  items: Array<{ vendor_sku: string; quantity: number; vendor_payout: unknown }>
}

/** Builds the common vendor request. unitPrice is the vendor's net (payout) unit price. */
export function buildVendorRequest(suborder: SuborderWithRelations): VendorOrderRequest {
  return {
    idempotencyKey: suborder.idempotency_key,
    marketplaceOrderId: suborder.order_id,
    vendorId: suborder.vendor.id,
    items: suborder.items.map((item) => ({
      vendorSku: item.vendor_sku,
      quantity: item.quantity,
      unitPrice: Math.round((Number(item.vendor_payout) / item.quantity) * 100) / 100,
    })),
  }
}

/** Resolves the adapter from the registry using only the vendor's configuration. */
export function resolveVendorAdapter(
  container: MedusaContainer,
  vendor: SuborderWithRelations["vendor"]
): VendorAdapter {
  return vendorAdapterRegistry.resolve(vendor.adapter_type, {
    endpoint: container.resolve<MockVendorModuleService>(MOCK_VENDOR_MODULE),
    config: vendor.adapter_config ?? {},
  })
}

export async function retrieveSuborderForSubmission(
  service: MarketplaceModuleService,
  suborderId: string
) {
  return (await service.retrieveVendorSuborder(suborderId, {
    relations: ["vendor", "items", "submissions"],
  })) as unknown as SuborderWithRelations & { status: string; submissions: unknown[] }
}

/** Persists every attempt in the audit log and the suborder's resulting status. */
export async function persistOutcome(
  service: MarketplaceModuleService,
  suborder: { id: string; idempotency_key: string; submissions?: unknown[] },
  outcome: SubmissionOutcome
) {
  const previousAttempts = suborder.submissions?.length ?? 0
  await service.createVendorSubmissions(
    outcome.attempts.map((attempt, i) => ({
      suborder_id: suborder.id,
      attempt: previousAttempts + i + 1,
      action: attempt.action,
      idempotency_key: suborder.idempotency_key,
      outcome: attempt.outcome,
      external_order_id: attempt.externalOrderId ?? null,
      message: attempt.message ?? null,
      request_payload: (attempt.requestPayload as Record<string, unknown>) ?? null,
    }))
  )
  await service.updateVendorSuborders({
    id: suborder.id,
    status: outcome.status,
    external_order_id: outcome.externalOrderId ?? null,
    status_message: outcome.message ?? null,
  })
}

/** Parent routing status derived from the independent suborder statuses. */
export async function refreshRoutingStatus(service: MarketplaceModuleService, orderId: string) {
  const suborders = await service.listVendorSuborders({ order_id: orderId })
  const routing_status = deriveRoutingStatus(suborders.map((s) => s.status))
  const [mpOrder] = await service.listMarketplaceOrders({ order_id: orderId })
  if (mpOrder) {
    await service.updateMarketplaceOrders({ id: mpOrder.id, routing_status })
  }
  return routing_status
}
