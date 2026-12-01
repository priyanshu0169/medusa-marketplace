import { MedusaContainer } from "@medusajs/framework/types"
import { Modules } from "@medusajs/framework/utils"
import { uploadFilesWorkflow } from "@medusajs/medusa/core-flows"
import { GalleryView, generateProductImageSvg, imageFileName } from "../../modules/catalog-ext/images/generate"
import { ResolvedTaxonomy, TaxonomyData } from "../../modules/catalog-ext/rules/taxonomy"
import { resolveCatalogExt } from "./catalog-taxonomy"
import type { VendorProductInput } from "./create-vendor-products"

/**
 * The URL of the generated image for a key: uploaded once through the File module, then reused. The lock keeps two
 * concurrent requests for the same key from uploading twice.
 */
export async function ensureGeneratedImage(
  container: MedusaContainer,
  spec: { key: string; title: string; category: string; view?: GalleryView; colourKey?: string }
): Promise<{ url: string; created: boolean }> {
  const catalogExt = resolveCatalogExt(container)
  const locking = container.resolve(Modules.LOCKING)
  return locking.execute(
    `generated-image:${spec.key}`,
    async () => {
      const [existing] = await catalogExt.listGeneratedImages({ key: spec.key })
      if (existing) return { url: existing.url, created: false }
      const svg = generateProductImageSvg(spec)
      const { result } = await uploadFilesWorkflow(container).run({
        input: {
          files: [{ filename: imageFileName(spec.key), mimeType: "image/svg+xml", content: Buffer.from(svg, "utf8").toString("base64"), access: "public" }],
        },
      })
      const file = result[0]
      await catalogExt.createGeneratedImages({ key: spec.key, file_id: file.id, url: file.url })
      return { url: file.url, created: true }
    },
    { timeout: 30 }
  )
}

/** Image key of a product row: its seed key, else vendor and SKU. */
export const imageKeyFor = (vendorCode: string, p: Pick<VendorProductInput, "vendor_sku" | "metadata">) =>
  typeof p.metadata?.seed_key === "string" ? p.metadata.seed_key : `vendor:${vendorCode}:${p.vendor_sku}`

/** Rows without a thumbnail or images get their generated image as thumbnail. Others are returned unchanged. */
export async function ensureProductImages(
  container: MedusaContainer,
  vendorCode: string,
  products: VendorProductInput[],
  taxonomy: ResolvedTaxonomy[],
  data: TaxonomyData
): Promise<VendorProductInput[]> {
  const categoryName = new Map(data.categories.map((c) => [c.id, c.name]))
  const out: VendorProductInput[] = []
  for (const [i, p] of products.entries()) {
    if (p.thumbnail || p.images?.length) {
      out.push(p)
      continue
    }
    const category = (taxonomy[i]?.category_id && categoryName.get(taxonomy[i].category_id!)) || "NexaMart"
    const { url } = await ensureGeneratedImage(container, { key: imageKeyFor(vendorCode, p), title: p.title, category })
    out.push({ ...p, thumbnail: url })
  }
  return out
}
