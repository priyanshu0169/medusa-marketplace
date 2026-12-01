import { MedusaRequest } from "@medusajs/framework/http"
import { ContainerRegistrationKeys, MedusaError, ProductStatus } from "@medusajs/framework/utils"

/** The sales channels of the request's publishable key (Medusa requires a key on every /store route). */
export function requestChannelIds(req: MedusaRequest): string[] {
  const ids = (req as any).publishable_key_context?.sales_channel_ids as string[] | undefined
  if (!ids?.length) throw new MedusaError(MedusaError.Types.INVALID_DATA, "A publishable API key with a sales channel is required")
  return ids
}

/**
 * Published products visible in the given channels, with their category and brand. In-memory: fine for the Phase 1
 * catalog (hundreds of products); Phase 2's search spike (D11) replaces it.
 */
export async function listVisibleProducts(req: MedusaRequest, channelIds: string[]) {
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
  const { data } = await query.graph({
    entity: "product",
    fields: ["id", "categories.id", "brand.id", "sales_channels.id"],
    filters: { status: ProductStatus.PUBLISHED },
  })
  return (data as any[]).filter((p) => (p.sales_channels ?? []).some((s: any) => channelIds.includes(s.id)))
}
