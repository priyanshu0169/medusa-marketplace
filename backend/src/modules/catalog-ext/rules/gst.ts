/**
 * Simulated GST slabs, framework-free. Rates are stored in basis points (1800 = 18%).
 * A category without its own record inherits its nearest ancestor's record; with none, 18% applies.
 */

export const GST_SLABS_BPS = [0, 500, 1200, 1800, 2800] as const
export const DEFAULT_GST_BPS = 1800

export type CategoryMetaLike = { category_id: string; gst_rate_bps: number; hsn_code?: string | null }

export function isGstSlab(bps: unknown): bps is number {
  return typeof bps === "number" && (GST_SLABS_BPS as readonly number[]).includes(bps)
}

/** Nearest record up the chain (nearest first), or the 18% default. */
export function effectiveGstSlab(
  chain: string[],
  metas: Map<string, CategoryMetaLike>
): { gst_rate_bps: number; hsn_code: string | null; source_category_id: string | null } {
  for (const id of chain) {
    const m = metas.get(id)
    if (m) return { gst_rate_bps: m.gst_rate_bps, hsn_code: m.hsn_code ?? null, source_category_id: id }
  }
  return { gst_rate_bps: DEFAULT_GST_BPS, hsn_code: null, source_category_id: null }
}

const percent = (bps: number) => `${bps / 100}%`

/** Medusa product type that carries the slab, e.g. "GST 18%". */
export const gstTypeName = (bps: number) => `GST ${percent(bps)}`

/** Tax rate name in the India tax region, e.g. "GST 18% (simulated)". */
export const gstRateName = (bps: number) => `GST ${percent(bps)} (simulated)`

/** Medusa tax rates are percentages. */
export const gstRatePercent = (bps: number) => bps / 100
