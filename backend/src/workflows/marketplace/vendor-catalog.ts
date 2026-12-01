import { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { resolveCatalogExt } from "./catalog-taxonomy"
import { loadVariantStock } from "./inventory"

export type VendorCatalogItem = {
  offer_id: string
  product_id: string
  variant_id: string
  title: string
  description: string | null
  product_status: string
  /** draft, pending, approved, rejected or changes_requested; null for products from before moderation existed. */
  moderation_status: string | null
  moderation_reason: string | null
  vendor_sku: string
  /** The commission base: equal to the selling price since D2 (legacy fixture rows keep their old reference). */
  reference_price: number
  /** What the buyer pays (the variant's price), and its currency. */
  buyer_price: number
  currency_code: string | null
  category: string | null
  brand: string | null
  thumbnail: string | null
  in_stock: number | null
  reserved: number | null
  channels: string[]
}

/** A vendor's offers joined with the Medusa product, its channels and stock. */
export async function loadVendorCatalog(
  container: MedusaContainer,
  vendorIds: string[]
): Promise<Record<string, VendorCatalogItem[]>> {
  const result: Record<string, VendorCatalogItem[]> = Object.fromEntries(vendorIds.map((id) => [id, []]))
  if (!vendorIds.length) {
    return result
  }
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const { data: offers } = await query.graph({
    entity: "vendor_offer",
    fields: [
      "id",
      "vendor_id",
      "vendor_sku",
      "reference_price",
      "created_at",
      "product_variant.id",
      "product_variant.prices.amount",
      "product_variant.prices.currency_code",
      "product_variant.product.id",
      "product_variant.product.thumbnail",
      "product_variant.product.categories.name",
      "product_variant.product.brand.name",
      "product_variant.product.title",
      "product_variant.product.description",
      "product_variant.product.status",
      "product_variant.product.sales_channels.name",
    ],
    filters: { vendor_id: vendorIds },
  })

  const withVariant = (offers as any[]).filter((o) => o.product_variant?.product)
  const stock = await loadVariantStock(container, withVariant.map((o) => o.product_variant.id))
  const productIds = [...new Set(withVariant.map((o) => o.product_variant.product.id))]
  const moderations = productIds.length ? await resolveCatalogExt(container).listProductModerations({ product_id: productIds }) : []
  const moderationByProduct = new Map(moderations.map((m) => [m.product_id, m]))

  for (const o of withVariant.sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))) {
    const p = o.product_variant.product
    const s = stock[o.product_variant.id]
    const price = o.product_variant.prices?.[0]
    const moderation = moderationByProduct.get(p.id)
    result[o.vendor_id]?.push({
      offer_id: o.id,
      product_id: p.id,
      variant_id: o.product_variant.id,
      title: p.title,
      description: p.description,
      product_status: p.status,
      moderation_status: moderation?.status ?? null,
      moderation_reason: moderation?.reason ?? null,
      vendor_sku: o.vendor_sku,
      reference_price: Number(o.reference_price),
      buyer_price: price ? Number(price.amount) : Number(o.reference_price),
      currency_code: price?.currency_code ?? null,
      category: p.categories?.[0]?.name ?? null,
      brand: p.brand?.name ?? null,
      thumbnail: p.thumbnail ?? null,
      in_stock: s ? s.stocked : null,
      reserved: s ? s.reserved : null,
      channels: (p.sales_channels ?? []).map((c: any) => c.name),
    })
  }
  return result
}
