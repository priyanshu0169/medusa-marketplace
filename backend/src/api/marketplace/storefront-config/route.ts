import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { paypalAvailable } from "../../../modules/paypal/availability"
import { resolveMarketplace } from "../../../workflows/marketplace/utils"

/**
 * Public bootstrap for the storefront: tenants (branding), the channels they
 * may use, and each channel's publishable API key. Publishable keys are public
 * by design — they only scope Store API requests to a sales channel.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
  const marketplace = resolveMarketplace(req.scope)

  const { data: keys } = await query.graph({
    entity: "api_key",
    fields: ["token", "revoked_at", "sales_channels.id", "sales_channels.name", "sales_channels.metadata"],
    filters: { type: "publishable" },
  })
  const channels = (keys as any[])
    .filter((k) => !k.revoked_at)
    .flatMap((k) =>
      (k.sales_channels ?? [])
        .filter((sc: any) => sc.metadata?.marketplace_channel)
        .map((sc: any) => ({
          code: sc.metadata.marketplace_channel as string,
          name: sc.name as string,
          sales_channel_id: sc.id as string,
          publishable_key: k.token as string,
        }))
    )

  // The store's default region (India once the NexaMart market is set up), else the first region (legacy fixture).
  const { data: regions } = await query.graph({
    entity: "region",
    fields: ["id", "name", "currency_code", "countries.iso_2", "payment_providers.id"],
  })
  const {
    data: [store],
  } = await query.graph({ entity: "store", fields: ["default_region_id"] })
  const defaultRegion: any = regions.find((r: any) => r.id === store?.default_region_id) ?? regions[0] ?? null
  const providers = new Set<string>((defaultRegion?.payment_providers ?? []).map((p: any) => p.id))
  const region = defaultRegion
    ? { id: defaultRegion.id, name: defaultRegion.name, currency_code: defaultRegion.currency_code, countries: defaultRegion.countries }
    : null

  const tenants = await marketplace.listTenantConfigs({}, { order: { is_default: "DESC", name: "ASC" } })

  res.json({
    region,
    channels,
    // Which payment methods the backend can accept in the default region, independent of the storefront's own
    // configuration. Invoice additionally needs a verified business customer in the Business channel.
    payments: {
      paypal: paypalAvailable() && providers.has("pp_paypal_paypal"),
      cod: providers.has("pp_cod_cod"),
    },
    tenants: tenants.map((t) => ({
      slug: t.slug,
      name: t.name,
      tagline: t.tagline,
      logo_text: t.logo_text,
      primary_color: t.primary_color,
      accent_color: t.accent_color,
      enabled_channels: t.enabled_channels,
      default_channel: t.default_channel,
      is_default: t.is_default,
    })),
  })
}
