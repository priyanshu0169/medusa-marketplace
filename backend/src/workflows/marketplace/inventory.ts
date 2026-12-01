import { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"

export type VariantStock = {
  variantId: string
  inventoryItemId: string
  locationId: string
  stocked: number
  reserved: number
}

/**
 * Stock per variant from Medusa's inventory module (first location level;
 * the PoC has one "Vendor Direct" location). Variants without inventory are
 * left out of the result.
 */
export async function loadVariantStock(
  container: MedusaContainer,
  variantIds: string[]
): Promise<Record<string, VariantStock>> {
  if (!variantIds.length) {
    return {}
  }
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const { data: variants } = await query.graph({
    entity: "product_variant",
    fields: [
      "id",
      "inventory_items.inventory_item_id",
      "inventory_items.inventory.location_levels.location_id",
      "inventory_items.inventory.location_levels.stocked_quantity",
      "inventory_items.inventory.location_levels.reserved_quantity",
    ],
    filters: { id: variantIds },
  })

  const result: Record<string, VariantStock> = {}
  for (const variant of variants as any[]) {
    const link = variant.inventory_items?.[0]
    const level = link?.inventory?.location_levels?.[0]
    if (!link || !level) {
      continue
    }
    result[variant.id] = {
      variantId: variant.id,
      inventoryItemId: link.inventory_item_id,
      locationId: level.location_id,
      stocked: Number(level.stocked_quantity),
      reserved: Number(level.reserved_quantity),
    }
  }
  return result
}

/** Removes the reservations Medusa created at checkout for these order line items. */
export async function releaseReservations(container: MedusaContainer, lineItemIds: string[]) {
  if (!lineItemIds.length) {
    return 0
  }
  const inventory = container.resolve(Modules.INVENTORY)
  const reservations = await inventory.listReservationItems({ line_item_id: lineItemIds })
  if (reservations.length) {
    await inventory.deleteReservationItems(reservations.map((r) => r.id))
  }
  return reservations.length
}
