import { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import {
  createRegionsWorkflow,
  createShippingOptionsWorkflow,
  createShippingProfilesWorkflow,
  createStockLocationsWorkflow,
  createTaxRatesWorkflow,
  createTaxRegionsWorkflow,
  linkSalesChannelsToStockLocationWorkflow,
  updateRegionsWorkflow,
  updateStoresWorkflow,
} from "@medusajs/medusa/core-flows"
import { DEFAULT_GST_BPS, GST_SLABS_BPS, gstRateName, gstRatePercent, gstTypeName } from "../../modules/catalog-ext/rules/gst"

/**
 * India market setup, idempotent: every step finds what an earlier run created (by country, name or metadata) and
 * only creates what is missing. Used by the NexaMart seed and by integration tests.
 */

export const INDIA = {
  regionName: "India",
  currency: "inr",
  country: "in",
  paymentProviders: ["pp_cod_cod", "pp_system_default"],
  deliveryLocation: "NexaMart delivery",
  fulfillmentSet: "India delivery",
  shippingOption: "Standard delivery",
}

export type SetupReport = Record<string, "created" | "existing" | "repaired">

export type IndiaMarket = {
  region: { id: string; currency_code: string }
  deliveryLocationId: string
  shippingProfileId: string
  shippingOptionId: string
  /** Product type id per GST slab in basis points. */
  gstTypeIds: Record<number, string>
  report: SetupReport
}

export async function ensureIndiaMarket(
  container: MedusaContainer,
  { salesChannelIds }: { salesChannelIds: string[] }
): Promise<IndiaMarket> {
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const link = container.resolve(ContainerRegistrationKeys.LINK)
  const storeModule = container.resolve(Modules.STORE)
  const taxModule = container.resolve(Modules.TAX)
  const productModule = container.resolve(Modules.PRODUCT)
  const pricingModule = container.resolve(Modules.PRICING)
  const fulfillment = container.resolve(Modules.FULFILLMENT)
  const report: SetupReport = {}

  // Region: the one that holds country "in", whatever its name.
  const { data: regions } = await query.graph({
    entity: "region",
    fields: ["id", "currency_code", "countries.iso_2", "payment_providers.id"],
  })
  let region: any = regions.find((r: any) => r.countries?.some((c: any) => c.iso_2 === INDIA.country))
  if (!region) {
    const { result } = await createRegionsWorkflow(container).run({
      input: {
        regions: [
          {
            name: INDIA.regionName,
            currency_code: INDIA.currency,
            countries: [INDIA.country],
            automatic_taxes: true,
            is_tax_inclusive: true,
            payment_providers: INDIA.paymentProviders,
            metadata: { seed_key: "nexamart:region:india" },
          },
        ],
      },
    })
    region = result[0]
    report.region = "created"
  } else {
    const have = new Set((region.payment_providers ?? []).map((p: any) => p.id))
    if (INDIA.paymentProviders.some((p) => !have.has(p))) {
      await updateRegionsWorkflow(container).run({
        input: { selector: { id: region.id }, update: { payment_providers: [...new Set([...have, ...INDIA.paymentProviders])] as string[] } },
      })
      report.region = "repaired"
    } else {
      report.region = "existing"
    }
  }

  // Store: INR is the default currency (other currencies stay supported) and India the default region.
  // INR prices are tax-inclusive. Medusa reads that from the *currency* price preference for prices without a region
  // rule (ours), and the store workflow rewrites every currency preference, so pass each one explicitly.
  const [store] = await storeModule.listStores({}, { relations: ["supported_currencies"] })
  const currencies = (store.supported_currencies ?? []).map((c: any) => c.currency_code)
  const inrDefault = store.supported_currencies?.find((c: any) => c.currency_code === INDIA.currency)?.is_default
  const currencyPrefs = await pricingModule.listPricePreferences({ attribute: "currency_code" })
  const inclusive = (code: string) => currencyPrefs.find((p) => p.value === code)?.is_tax_inclusive ?? false
  if (!inrDefault || store.default_region_id !== region.id || !inclusive(INDIA.currency)) {
    await updateStoresWorkflow(container).run({
      input: {
        selector: { id: store.id },
        update: {
          supported_currencies: [
            { currency_code: INDIA.currency, is_default: true, is_tax_inclusive: true },
            ...currencies
              .filter((c) => c !== INDIA.currency)
              .map((c) => ({ currency_code: c, is_default: false, is_tax_inclusive: inclusive(c) })),
          ],
          default_region_id: region.id,
        },
      },
    })
    report.store = "repaired"
  } else {
    report.store = "existing"
  }

  // GST product types, one per slab.
  const typeNames = GST_SLABS_BPS.map(gstTypeName)
  const existingTypes = await productModule.listProductTypes({ value: typeNames } as any)
  const missingTypes = typeNames.filter((n) => !existingTypes.some((t) => t.value === n))
  const createdTypes = missingTypes.length
    ? await productModule.createProductTypes(missingTypes.map((value) => ({ value, metadata: { seed_key: `nexamart:type:${value}` } })))
    : []
  const typeByName = new Map([...existingTypes, ...createdTypes].map((t) => [t.value, t.id]))
  const gstTypeIds = Object.fromEntries(GST_SLABS_BPS.map((bps) => [bps, typeByName.get(gstTypeName(bps))!]))
  report.gst_types = missingTypes.length ? "created" : "existing"

  // Tax region with 18% as the default rate, and one rate per other slab bound to its product type.
  let [taxRegion] = await taxModule.listTaxRegions({ country_code: INDIA.country, parent_id: null } as any)
  if (!taxRegion) {
    const { result } = await createTaxRegionsWorkflow(container).run({
      input: [
        {
          country_code: INDIA.country,
          provider_id: "tp_system",
          default_tax_rate: { rate: gstRatePercent(DEFAULT_GST_BPS), code: "GST18", name: gstRateName(DEFAULT_GST_BPS) },
        },
      ],
    })
    taxRegion = result[0] as any
    report.tax_region = "created"
  } else {
    report.tax_region = "existing"
  }
  const rates = await taxModule.listTaxRates({ tax_region_id: taxRegion.id })
  const missingRates = GST_SLABS_BPS.filter((bps) => bps !== DEFAULT_GST_BPS && !rates.some((r) => r.code === `GST${bps / 100}`))
  if (missingRates.length) {
    await createTaxRatesWorkflow(container).run({
      input: missingRates.map((bps) => ({
        tax_region_id: taxRegion.id,
        rate: gstRatePercent(bps),
        code: `GST${bps / 100}`,
        name: gstRateName(bps),
        rules: [{ reference: "product_type", reference_id: gstTypeIds[bps] }],
      })),
    })
  }
  report.tax_rates = missingRates.length ? "created" : "existing"

  // Delivery: a location with a fulfillment set for India and one free option, linked to the marketplace channels.
  const { data: locations } = await query.graph({
    entity: "stock_location",
    fields: ["id", "name", "sales_channels.id", "fulfillment_sets.id", "fulfillment_sets.name", "fulfillment_sets.service_zones.id"],
    filters: { name: INDIA.deliveryLocation },
  })
  let location: any = locations[0]
  if (!location) {
    const { result } = await createStockLocationsWorkflow(container).run({
      input: {
        locations: [
          {
            name: INDIA.deliveryLocation,
            address: { address_1: "Outer Ring Road", city: "Bengaluru", province: "KA", postal_code: "560103", country_code: "IN" },
            metadata: { seed_key: "nexamart:location:delivery" },
          },
        ],
      },
    })
    location = { ...result[0], sales_channels: [], fulfillment_sets: [] }
    await link.create({
      [Modules.STOCK_LOCATION]: { stock_location_id: location.id },
      [Modules.FULFILLMENT]: { fulfillment_provider_id: "manual_manual" },
    })
    report.delivery_location = "created"
  } else {
    report.delivery_location = "existing"
  }

  const linked = new Set((location.sales_channels ?? []).map((s: any) => s.id))
  const toLink = salesChannelIds.filter((id) => !linked.has(id))
  if (toLink.length) {
    await linkSalesChannelsToStockLocationWorkflow(container).run({ input: { id: location.id, add: toLink } })
  }

  let fset: any = location.fulfillment_sets?.find((f: any) => f.name === INDIA.fulfillmentSet)
  if (!fset) {
    fset = await fulfillment.createFulfillmentSets({
      name: INDIA.fulfillmentSet,
      type: "shipping",
      service_zones: [{ name: "India", geo_zones: [{ country_code: INDIA.country, type: "country" }] }],
    })
    await link.create({
      [Modules.STOCK_LOCATION]: { stock_location_id: location.id },
      [Modules.FULFILLMENT]: { fulfillment_set_id: fset.id },
    })
  }
  const serviceZoneId = fset.service_zones[0].id

  let [shippingProfile] = await fulfillment.listShippingProfiles({ type: "default" })
  if (!shippingProfile) {
    const { result } = await createShippingProfilesWorkflow(container).run({
      input: { data: [{ name: "Default Shipping Profile", type: "default" }] },
    })
    shippingProfile = result[0]
  }

  let [option] = await fulfillment.listShippingOptions({ name: INDIA.shippingOption, service_zone: { id: serviceZoneId } } as any)
  if (!option) {
    const { result } = await createShippingOptionsWorkflow(container).run({
      input: [
        {
          name: INDIA.shippingOption,
          price_type: "flat",
          provider_id: "manual_manual",
          service_zone_id: serviceZoneId,
          shipping_profile_id: shippingProfile.id,
          type: { label: "Standard", description: "Free delivery anywhere in India (demo).", code: "standard" },
          prices: [
            { currency_code: INDIA.currency, amount: 0 },
            { region_id: region.id, amount: 0 },
          ],
          rules: [
            { attribute: "enabled_in_store", value: "true", operator: "eq" },
            { attribute: "is_return", value: "false", operator: "eq" },
          ],
        },
      ],
    })
    option = result[0] as any
    report.shipping_option = "created"
  } else {
    report.shipping_option = "existing"
  }

  return {
    region: { id: region.id, currency_code: region.currency_code },
    deliveryLocationId: location.id,
    shippingProfileId: shippingProfile.id,
    shippingOptionId: option.id,
    gstTypeIds,
    report,
  }
}

/** Ids of the sales channels the storefront uses (metadata.marketplace_channel), by code. */
export async function marketplaceChannels(container: MedusaContainer): Promise<Record<string, string>> {
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const { data } = await query.graph({ entity: "sales_channel", fields: ["id", "metadata"] })
  return Object.fromEntries(
    (data as any[]).filter((c) => c.metadata?.marketplace_channel).map((c) => [c.metadata.marketplace_channel, c.id])
  )
}
