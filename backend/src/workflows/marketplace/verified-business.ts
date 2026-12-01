import { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { createCustomerGroupsWorkflow } from "@medusajs/medusa/core-flows"

/** The customer group whose members may buy in the Business channel. Found by metadata, so renaming it is safe. */
export const VERIFIED_BUSINESS_GROUP = { name: "Verified businesses", metadata: { marketplace_group: "verified_business" } }

export async function findVerifiedBusinessGroup(container: MedusaContainer) {
  const customers = container.resolve(Modules.CUSTOMER)
  const groups = await customers.listCustomerGroups({}, { select: ["id", "name", "metadata"], take: 1000 })
  return groups.find((g) => (g.metadata as any)?.marketplace_group === VERIFIED_BUSINESS_GROUP.metadata.marketplace_group)
}

export async function ensureVerifiedBusinessGroup(container: MedusaContainer) {
  const existing = await findVerifiedBusinessGroup(container)
  if (existing) return existing
  const { result } = await createCustomerGroupsWorkflow(container).run({
    input: { customersData: [{ name: VERIFIED_BUSINESS_GROUP.name, metadata: VERIFIED_BUSINESS_GROUP.metadata }] },
  })
  return result[0]
}

/** Whether a customer is a verified business (a member of the group). */
export async function isVerifiedBusiness(container: MedusaContainer, customerId: string | null | undefined) {
  if (!customerId) return false
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const {
    data: [customer],
  } = await query.graph({ entity: "customer", fields: ["id", "groups.id", "groups.metadata"], filters: { id: customerId } })
  return Boolean(
    (customer as any)?.groups?.some((g: any) => g?.metadata?.marketplace_group === VERIFIED_BUSINESS_GROUP.metadata.marketplace_group)
  )
}
