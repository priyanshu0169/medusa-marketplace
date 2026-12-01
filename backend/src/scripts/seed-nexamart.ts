import { ExecArgs } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { seedNexamart } from "./nexamart/seed"
import { SeedSize } from "./nexamart/generate"

/**
 * npm run seed:nexamart            small dataset (about 60 products)
 * npm run seed:nexamart -- full    full dataset (264 products, 500 customers)
 * `medusa exec` only passes positional arguments, so the size is a word, not a --flag. NEXAMART_SEED_SIZE also works.
 * Safe to rerun: it only creates what is missing. Refuses NODE_ENV=production.
 */
export default async function run({ container, args }: ExecArgs) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const size = (args ?? []).find((a) => a === "small" || a === "full") ?? process.env.NEXAMART_SEED_SIZE ?? "small"
  if (size !== "small" && size !== "full") throw new Error(`The size must be small or full, not ${size}`)

  const started = Date.now()
  const report = await seedNexamart(container, { size: size as SeedSize, log: (m) => logger.info(m) })
  const rows = Object.entries(report).map(
    ([kind, c]) => `  ${kind.padEnd(24)} created ${String(c.created).padStart(4)}   existing ${String(c.existing).padStart(4)}   repaired ${c.repaired}`
  )
  logger.info([`NexaMart seed (${size}) finished in ${Math.round((Date.now() - started) / 1000)} s:`, ...rows].join("\n"))
}
