import { ExecArgs } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { updateRegionsWorkflow } from "@medusajs/medusa/core-flows"

const PROVIDERS = ["pp_system_default", "pp_paypal_paypal"]

/** One-off for databases seeded before PayPal existed: enables PayPal in every region. */
export default async function enablePayPal({ container }: ExecArgs) {
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const { data: regions } = await query.graph({ entity: "region", fields: ["id", "name", "payment_providers.id"] })
  for (const region of regions) {
    const current = (region.payment_providers ?? []).map((p: any) => p.id)
    const next = [...new Set([...current, ...PROVIDERS])]
    if (next.length === current.length) continue
    await updateRegionsWorkflow(container).run({
      input: { selector: { id: region.id }, update: { payment_providers: next } },
    })
    logger.info(`Region ${region.name}: payment providers ${next.join(", ")}`)
  }
}
