import { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { createStockLocationsWorkflow, linkSalesChannelsToStockLocationWorkflow } from "@medusajs/medusa/core-flows"
import { MARKETPLACE_MODULE } from "../../modules/marketplace"

type VendorRef = { id: string; code: string; name: string }

/**
 * The vendor's own stock location, created on first need and linked to the vendor and to both marketplace sales
 * channels. One location serving both channels means one inventory level per variant: Business and Consumer sell
 * from the same stock. Idempotent and safe to call concurrently for different vendors.
 */
export async function ensureVendorStockLocation(
  container: MedusaContainer,
  vendor: VendorRef,
  { salesChannelIds, address }: { salesChannelIds: string[]; address?: { city?: string; province?: string; postal_code?: string; address_1?: string; country_code?: string } }
): Promise<{ id: string; created: boolean }> {
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const link = container.resolve(ContainerRegistrationKeys.LINK)
  const locking = container.resolve(Modules.LOCKING)

  return locking.execute(
    `vendor-stock-location:${vendor.id}`,
    async () => {
      const { data } = await query.graph({
        entity: "vendor",
        fields: ["id", "stock_location.id", "stock_location.sales_channels.id"],
        filters: { id: vendor.id },
      })
      const existing = (data[0] as any)?.stock_location
      if (existing) {
        const have = new Set((existing.sales_channels ?? []).map((s: any) => s.id))
        const add = salesChannelIds.filter((id) => !have.has(id))
        if (add.length) await linkSalesChannelsToStockLocationWorkflow(container).run({ input: { id: existing.id, add } })
        return { id: existing.id as string, created: false }
      }

      const { result } = await createStockLocationsWorkflow(container).run({
        input: {
          locations: [
            {
              name: `${vendor.name} warehouse`,
              address: {
                address_1: address?.address_1 ?? "",
                city: address?.city ?? "",
                province: address?.province ?? "",
                postal_code: address?.postal_code ?? "",
                country_code: (address?.country_code ?? "IN").toUpperCase(),
              },
              metadata: { vendor_code: vendor.code },
            },
          ],
        },
      })
      const location = result[0]
      await link.create({
        [MARKETPLACE_MODULE]: { vendor_id: vendor.id },
        [Modules.STOCK_LOCATION]: { stock_location_id: location.id },
      })
      if (salesChannelIds.length) {
        await linkSalesChannelsToStockLocationWorkflow(container).run({ input: { id: location.id, add: salesChannelIds } })
      }
      return { id: location.id, created: true }
    },
    { timeout: 30 }
  )
}
