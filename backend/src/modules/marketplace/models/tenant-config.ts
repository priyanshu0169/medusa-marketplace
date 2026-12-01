import { model } from "@medusajs/framework/utils"

/**
 * Basic storefront tenant (marketplace or clinic-branded white-label store).
 * Cosmetic branding plus which channels (Medusa sales channels) it may use;
 * this is NOT production tenant isolation.
 */
export const TenantConfig = model.define("tenant_config", {
  id: model.id({ prefix: "tnt" }).primaryKey(),
  slug: model.text().unique(),
  name: model.text(),
  tagline: model.text().nullable(),
  logo_text: model.text(),
  primary_color: model.text(),
  accent_color: model.text(),
  // e.g. ["business", "consumer"]
  enabled_channels: model.array(),
  default_channel: model.text(),
  is_default: model.boolean().default(false),
})
