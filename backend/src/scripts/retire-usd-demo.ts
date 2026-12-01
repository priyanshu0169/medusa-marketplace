import { ExecArgs } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { restoreUsdDemo, retireUsdDemo } from "./nexamart/retire-usd"

/**
 * npm run retire:usd          unpublishes the legacy USD demo and makes India the default region. Deletes nothing.
 * npm run retire:usd -- undo  restores what retirement changed (statuses, offers, region mark); India stays default.
 */
export default async function run({ container, args }: ExecArgs) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  if ((args ?? []).includes("undo")) {
    logger.info(`Legacy USD demo restored: ${JSON.stringify(await restoreUsdDemo(container))}`)
  } else {
    logger.info(`Legacy USD demo retired: ${JSON.stringify(await retireUsdDemo(container))}`)
  }
}
