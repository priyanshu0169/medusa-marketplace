import { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { rebuildSearchIndex } from "../modules/catalog-search/indexer"

/** Safety net for the event-driven refresh: rebuilds the whole product search read model every 15 minutes. */
export default async function rebuildSearchIndexJob(container: MedusaContainer) {
  const report = await rebuildSearchIndex(container)
  container.resolve(ContainerRegistrationKeys.LOGGER).info(`Search index rebuilt: ${report.indexed} products, ${report.vocabulary} words`)
}

export const config = { name: "rebuild-search-index", schedule: "*/15 * * * *" }
