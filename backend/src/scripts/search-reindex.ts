import { ExecArgs } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { rebuildSearchIndex } from "../modules/catalog-search/indexer"

/** npm run search:reindex — rebuilds the product search read model and vocabulary from Medusa's data. */
export default async function run({ container }: ExecArgs) {
  const report = await rebuildSearchIndex(container)
  container.resolve(ContainerRegistrationKeys.LOGGER).info(`Search index rebuilt: ${JSON.stringify(report)}`)
}
