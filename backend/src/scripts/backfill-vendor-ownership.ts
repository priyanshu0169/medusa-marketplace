import { ExecArgs } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { backfillVendorOwnership } from "./nexamart/backfill-ownership"

/** npm run backfill:ownership — owner links, vendor stock locations and moderation records for older data. */
export default async function run({ container }: ExecArgs) {
  const report = await backfillVendorOwnership(container)
  container.resolve(ContainerRegistrationKeys.LOGGER).info(`Backfill finished: ${JSON.stringify(report)}`)
}
