import { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys, MedusaError, Modules } from "@medusajs/framework/utils"
import { updateProductsWorkflow, updateProductVariantsWorkflow } from "@medusajs/medusa/core-flows"
import { changedModeratedFields } from "../../../../../modules/catalog-ext/rules/moderation"
import { loadCatalogContext } from "../../../../../workflows/marketplace/catalog-context"
import { loadTaxonomy, resolveTaxonomyOrThrow } from "../../../../../workflows/marketplace/catalog-taxonomy"
import { loadVariantStock } from "../../../../../workflows/marketplace/inventory"
import {
  loadProductCatalogState,
  replaceProductAttributes,
  setProductBrand,
  transitionProducts,
} from "../../../../../workflows/marketplace/product-moderation"
import { resolveMarketplace } from "../../../../../workflows/marketplace/utils"
import { loadVendorCatalog } from "../../../../../workflows/marketplace/vendor-catalog"
import { UpdateVendorProductBody } from "../../../validators"

/**
 * Edit one of the vendor's own products: title, description, price, stock, category, brand, attributes.
 * Rejected and suspended vendors can't edit (S8). Changing a moderated field (title, category, brand, attributes)
 * of an approved product sends it back to review; price, stock and description don't.
 */
export async function POST(req: AuthenticatedMedusaRequest<UpdateVendorProductBody>, res: MedusaResponse) {
  const vendorId = req.auth_context.actor_id
  const vendor = await resolveMarketplace(req.scope).retrieveVendor(vendorId)
  const item = (await loadVendorCatalog(req.scope, [vendorId]))[vendorId].find((p) => p.offer_id === req.params.offer_id)
  if (!item) {
    throw new MedusaError(MedusaError.Types.NOT_FOUND, `Product ${req.params.offer_id} not found`)
  }
  if (!["active", "onboarding"].includes(vendor.status)) {
    throw new MedusaError(MedusaError.Types.NOT_ALLOWED, `Vendor is ${vendor.status}; the catalog is locked`)
  }
  const body = req.validatedBody
  const state = await loadProductCatalogState(req.scope, item.product_id)

  // Validate everything before writing anything.
  const taxonomyTouched = body.category_handle !== undefined || body.brand_slug !== undefined || body.attributes !== undefined
  const next = {
    category: body.category_handle !== undefined ? body.category_handle || null : state.category,
    brand: body.brand_slug !== undefined ? body.brand_slug || null : state.brand,
    attributes: body.attributes !== undefined ? body.attributes ?? {} : state.attributes,
  }
  const data = taxonomyTouched ? await loadTaxonomy(req.scope) : undefined
  const [resolved] = taxonomyTouched
    ? await resolveTaxonomyOrThrow(req.scope, [{ category_handle: next.category, brand_slug: next.brand, attributes: next.attributes }], data)
    : [undefined]
  const changed = changedModeratedFields(
    { title: state.product.title, category: state.category, brand: state.brand, attributes: state.attributes },
    {
      ...(body.title !== undefined ? { title: body.title } : {}),
      ...(taxonomyTouched ? { category: next.category, brand: next.brand, attributes: next.attributes } : {}),
    }
  )

  if (body.title !== undefined || body.description !== undefined || resolved) {
    await updateProductsWorkflow(req.scope).run({
      input: {
        selector: { id: item.product_id },
        update: {
          ...(body.title !== undefined ? { title: body.title } : {}),
          ...(body.description !== undefined ? { description: body.description } : {}),
          ...(resolved ? { category_ids: resolved.category_id ? [resolved.category_id] : [] } : {}),
          ...(resolved?.type_id ? { type_id: resolved.type_id } : {}),
        },
      },
    })
  }
  if (resolved) {
    await setProductBrand(req.scope, item.product_id, state.brand_id, resolved.brand_id)
    await replaceProductAttributes(req.scope, item.product_id, resolved.values)
  }
  if (body.price !== undefined) {
    // D2: the buyer pays exactly the vendor's price; the offer keeps it as the commission base.
    await resolveMarketplace(req.scope).updateVendorOffers({ id: item.offer_id, reference_price: body.price })
    const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
    const { data: variants } = await query.graph({
      entity: "product_variant",
      fields: ["prices.currency_code"],
      filters: { id: item.variant_id },
    })
    const currency = (variants[0] as any)?.prices?.[0]?.currency_code ?? (await loadCatalogContext(req.scope)).currencyCode
    await updateProductVariantsWorkflow(req.scope).run({
      input: { selector: { id: item.variant_id }, update: { prices: [{ currency_code: currency, amount: body.price }] } },
    })
  }
  if (body.stock !== undefined) {
    const stock = (await loadVariantStock(req.scope, [item.variant_id]))[item.variant_id]
    if (!stock) {
      throw new MedusaError(MedusaError.Types.NOT_FOUND, "This product has no inventory record")
    }
    await req.scope.resolve(Modules.INVENTORY).updateInventoryLevels([
      { inventory_item_id: stock.inventoryItemId, location_id: stock.locationId, stocked_quantity: body.stock },
    ])
  }
  if (changed.length) {
    await transitionProducts(req.scope, [item.product_id], "edit_moderated")
  }

  const updated = (await loadVendorCatalog(req.scope, [vendorId]))[vendorId].find((p) => p.offer_id === item.offer_id)
  res.json({ product: updated, review_required: changed.length > 0 && state.moderation?.status === "approved" })
}
