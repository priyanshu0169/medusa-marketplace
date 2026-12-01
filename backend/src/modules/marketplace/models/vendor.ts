import { model } from "@medusajs/framework/utils"
import { VendorOffer } from "./vendor-offer"
import { VendorSuborder } from "./vendor-suborder"

/**
 * A supplier that sells through the marketplace. `adapter_type` is the key the
 * order router uses to look up the integration in the adapter registry, so no
 * vendor-specific branching is needed in checkout.
 *
 * Self-registered vendors start as `onboarding` (awaiting admin review) and
 * become `active` or `rejected`. The vendor's id is also its login actor id
 * (auth identity app_metadata.vendor_id).
 */
export const Vendor = model.define("vendor", {
  id: model.id({ prefix: "ven" }).primaryKey(),
  code: model.text().unique(),
  name: model.text(),
  status: model.enum(["active", "onboarding", "rejected", "suspended"]).default("active"),
  contact_name: model.text().nullable(),
  email: model.text().nullable(),
  phone: model.text().nullable(),
  description: model.text().nullable(),
  review_note: model.text().nullable(),
  reviewed_at: model.dateTime().nullable(),
  adapter_type: model.text(),
  integration_type: model.text(),
  supported_capabilities: model.array(),
  // Share of the vendor reference price retained by the marketplace (0.10 = 10%).
  commission_rate: model.float().default(0.1),
  // Mock-only adapter settings, e.g. { simulation_mode: "accept" | "reject" | "timeout" | "unavailable" }.
  // A real adapter would hold non-secret config here; credentials belong in a secret store.
  adapter_config: model.json().default({} as any),
  // Seed labels (demo, seed_key) and profile details until the vendor business profile exists.
  metadata: model.json().nullable(),
  offers: model.hasMany(() => VendorOffer, { mappedBy: "vendor" }),
  suborders: model.hasMany(() => VendorSuborder, { mappedBy: "vendor" }),
})
