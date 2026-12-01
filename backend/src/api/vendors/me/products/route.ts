import { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { addVendorProducts } from "../../../../workflows/marketplace/add-vendor-products"
import { resolveMarketplace } from "../../../../workflows/marketplace/utils"
import { loadVendorCatalog } from "../../../../workflows/marketplace/vendor-catalog"
import { CreateVendorProductsBody } from "../../validators"

export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const vendorId = req.auth_context.actor_id
  const catalog = await loadVendorCatalog(req.scope, [vendorId])
  res.json({ products: catalog[vendorId] })
}

/**
 * Add one product (form) or many (CSV upload) to the vendor's catalog. The vendor sets the selling price; every new
 * product waits for admin approval (moderation status `pending`) before it is listed.
 */
export async function POST(req: AuthenticatedMedusaRequest<CreateVendorProductsBody>, res: MedusaResponse) {
  const marketplace = resolveMarketplace(req.scope)
  const vendor = await marketplace.retrieveVendor(req.auth_context.actor_id)
  if (!["active", "onboarding"].includes(vendor.status)) {
    throw new MedusaError(MedusaError.Types.NOT_ALLOWED, `Vendor is ${vendor.status}; the catalog is locked`)
  }

  const { products } = req.validatedBody
  const skus = products.map((p) => p.vendor_sku.toUpperCase())
  const dupInUpload = skus.filter((s, i) => skus.indexOf(s) !== i)
  const existing = new Set(
    (await marketplace.listVendorOffers({ vendor_id: vendor.id })).map((o) => o.vendor_sku.toUpperCase())
  )
  const dupExisting = skus.filter((s) => existing.has(s))
  if (dupInUpload.length || dupExisting.length) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      [
        dupInUpload.length ? `Repeated SKUs in this upload: ${[...new Set(dupInUpload)].join(", ")}` : "",
        dupExisting.length ? `SKUs already in your catalog: ${dupExisting.join(", ")}` : "",
      ]
        .filter(Boolean)
        .join(". ")
    )
  }

  await addVendorProducts(req.scope, vendor, products)
  const catalog = await loadVendorCatalog(req.scope, [vendor.id])
  res.status(201).json({ created: products.length, products: catalog[vendor.id] })
}
