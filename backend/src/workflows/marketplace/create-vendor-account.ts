import {
  createStep,
  createWorkflow,
  StepResponse,
  transform,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk"
import { setAuthAppMetadataStep } from "@medusajs/medusa/core-flows"
import { VENDOR_PORTAL_ADAPTER } from "../../modules/marketplace/adapters/vendor-portal-adapter"
import { slugify } from "./catalog-context"
import { resolveMarketplace } from "./utils"

export type CreateVendorAccountInput = {
  auth_identity_id: string
  vendor: {
    name: string
    contact_name: string
    email: string
    phone?: string | null
    description?: string | null
  }
}

/** New vendors start in `onboarding` and use the vendor portal for orders. */
export const createVendorRecordStep = createStep(
  "create-vendor-record",
  async (input: CreateVendorAccountInput["vendor"], { container }) => {
    const marketplace = resolveMarketplace(container)
    const base = slugify(input.name).slice(0, 30) || "vendor"
    const taken = new Set((await marketplace.listVendors({}, { select: ["code"] })).map((v) => v.code))
    let code = base
    for (let i = 2; taken.has(code); i++) code = `${base}-${i}`

    const vendor = await marketplace.createVendors({
      code,
      name: input.name.trim(),
      contact_name: input.contact_name.trim(),
      email: input.email.trim().toLowerCase(),
      phone: input.phone?.trim() || null,
      description: input.description?.trim() || null,
      status: "onboarding",
      adapter_type: VENDOR_PORTAL_ADAPTER,
      integration_type: "Vendor portal (manual accept/reject)",
      supported_capabilities: ["portal_orders", "catalog_upload", "inventory"],
      commission_rate: 0.1,
      adapter_config: {},
    })
    return new StepResponse(vendor, vendor.id)
  },
  async (vendorId, { container }) => {
    if (vendorId) await resolveMarketplace(container).deleteVendors(vendorId)
  }
)

/**
 * Self-service vendor registration: creates the vendor and binds it to the
 * auth identity, so the next login yields a token whose actor_id is the vendor.
 */
export const createVendorAccountWorkflow = createWorkflow(
  "create-vendor-account",
  (input: CreateVendorAccountInput) => {
    const vendor = createVendorRecordStep(input.vendor)
    const appMetadata = transform({ input, vendor }, ({ input, vendor }) => ({
      authIdentityId: input.auth_identity_id,
      actorType: "vendor",
      value: vendor.id,
    }))
    setAuthAppMetadataStep(appMetadata)
    return new WorkflowResponse(vendor)
  }
)
