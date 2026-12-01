import { MedusaContainer } from "@medusajs/framework/types"
import { MedusaError, Modules } from "@medusajs/framework/utils"
import { CATALOG_EXT_MODULE } from "../../modules/catalog-ext"
import CatalogExtModuleService from "../../modules/catalog-ext/service"
import { GST_SLABS_BPS, gstTypeName } from "../../modules/catalog-ext/rules/gst"
import { resolveTaxonomyRows, TaxonomyData, TaxonomyRow } from "../../modules/catalog-ext/rules/taxonomy"

export const resolveCatalogExt = (container: MedusaContainer) => container.resolve<CatalogExtModuleService>(CATALOG_EXT_MODULE)

/** Everything needed to resolve taxonomy fields of product rows. Small tables: loaded whole, once per request. */
export async function loadTaxonomy(container: MedusaContainer): Promise<TaxonomyData> {
  const catalogExt = resolveCatalogExt(container)
  const productModule = container.resolve(Modules.PRODUCT)
  const [categories, definitions, metas, brands, types] = await Promise.all([
    productModule.listProductCategories({}, { select: ["id", "handle", "name", "parent_category_id", "is_active", "is_internal"], take: 5000 }),
    catalogExt.listAttributeDefinitions({}, { take: 5000 }),
    catalogExt.listCategoryMetas({}, { take: 5000 }),
    catalogExt.listBrands({}, { take: 5000 }),
    productModule.listProductTypes({ value: GST_SLABS_BPS.map(gstTypeName) } as any),
  ])
  return {
    categories: categories.map((c) => ({
      id: c.id,
      handle: c.handle,
      name: c.name,
      parent_category_id: c.parent_category_id ?? null,
      is_active: c.is_active,
      is_internal: c.is_internal,
    })),
    definitions: definitions as any,
    metas: metas.map((m) => ({ category_id: m.category_id, gst_rate_bps: m.gst_rate_bps, hsn_code: m.hsn_code })),
    brands: brands.map((b) => ({ id: b.id, slug: b.slug, name: b.name, is_active: b.is_active })),
    gstTypeIds: Object.fromEntries(types.map((t) => [t.value, t.id])),
  }
}

/** Resolves rows or throws 400 with every problem, so nothing is created from an invalid upload. */
export async function resolveTaxonomyOrThrow(container: MedusaContainer, rows: TaxonomyRow[], data?: TaxonomyData) {
  const result = resolveTaxonomyRows(data ?? (await loadTaxonomy(container)), rows)
  if (!result.ok) throw new MedusaError(MedusaError.Types.INVALID_DATA, result.errors.join(". "))
  return result.rows
}
