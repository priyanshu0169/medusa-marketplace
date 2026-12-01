/**
 * Resolves the taxonomy fields of product rows (category handle, brand slug, attribute values) against loaded
 * catalog data, framework-free. Every row is checked and all errors are reported together, naming the row, so an
 * upload either passes completely or creates nothing.
 */
import {
  AttributeDefinitionLike,
  AttributeValidation,
  categoryChain,
  CategoryNodeLike,
  effectiveAttributes,
  TypedAttributeValue,
  validateAttributeValues,
} from "./attributes"
import { CategoryMetaLike, effectiveGstSlab, gstTypeName } from "./gst"

export type TaxonomyCategory = CategoryNodeLike & { handle: string; name: string; is_active: boolean; is_internal?: boolean }
export type TaxonomyBrand = { id: string; slug: string; name: string; is_active: boolean }

export type TaxonomyData = {
  categories: TaxonomyCategory[]
  definitions: AttributeDefinitionLike[]
  metas: CategoryMetaLike[]
  brands: TaxonomyBrand[]
  /** Product type id by name ("GST 18%"); empty when the India market isn't set up. */
  gstTypeIds: Record<string, string>
}

export type TaxonomyRow = {
  category_handle?: string | null
  brand_slug?: string | null
  attributes?: Record<string, unknown> | null
}

export type ResolvedTaxonomy = {
  category_id: string | null
  brand_id: string | null
  gst_rate_bps: number
  hsn_code: string | null
  type_id: string | null
  values: TypedAttributeValue[]
}

export function resolveTaxonomyRows(
  data: TaxonomyData,
  rows: TaxonomyRow[]
): { ok: true; rows: ResolvedTaxonomy[] } | { ok: false; errors: string[] } {
  const byHandle = new Map(data.categories.map((c) => [c.handle, c]))
  const byId = new Map(data.categories.map((c) => [c.id, c]))
  const brandBySlug = new Map(data.brands.map((b) => [b.slug, b]))
  const metas = new Map(data.metas.map((m) => [m.category_id, m]))
  const errors: string[] = []
  const prefix = (i: number) => (rows.length > 1 ? `Row ${i + 1}: ` : "")

  const resolved = rows.map((row, i) => {
    const handle = row.category_handle?.trim()
    const slug = row.brand_slug?.trim()
    let chain: string[] = []
    let category_id: string | null = null
    let categoryInvalid = false
    if (handle) {
      const category = byHandle.get(handle)
      if (!category || !category.is_active || category.is_internal) {
        errors.push(`${prefix(i)}Unknown category "${handle}"`)
        categoryInvalid = true
      } else {
        category_id = category.id
        chain = categoryChain(category.id, byId)
      }
    }
    let brand_id: string | null = null
    if (slug) {
      const brand = brandBySlug.get(slug)
      if (!brand || !brand.is_active) errors.push(`${prefix(i)}Brand "${slug}" doesn't exist or is inactive`)
      else brand_id = brand.id
    }
    const effective = effectiveAttributes(chain, data.definitions)
    // With an unknown category, attribute errors would only repeat that problem for every key sent.
    const check: AttributeValidation = categoryInvalid ? { ok: true, values: [] } : validateAttributeValues(effective, row.attributes ?? {})
    if (!check.ok) errors.push(...check.errors.map((e) => `${prefix(i)}${e}`))
    const gst = effectiveGstSlab(chain, metas)
    return {
      category_id,
      brand_id,
      gst_rate_bps: gst.gst_rate_bps,
      hsn_code: gst.hsn_code,
      type_id: data.gstTypeIds[gstTypeName(gst.gst_rate_bps)] ?? null,
      values: check.ok ? check.values : [],
    }
  })
  return errors.length ? { ok: false, errors } : { ok: true, rows: resolved }
}
