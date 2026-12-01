import { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { rebuildSearchIndex, reindexProducts } from "./indexer"

/**
 * Collects product ids from events and reindexes them together shortly afterwards, so a burst of events (a seed run,
 * a bulk upload) becomes a few batched reindexes instead of one per event. A full rebuild request wins over ids.
 * Failures are logged, never thrown: the scheduled full rebuild repairs anything missed.
 */
const DELAY_MS = 750
let pending = new Set<string>()
let fullPending = false
let timer: NodeJS.Timeout | null = null
let running: Promise<void> | null = null

export function scheduleReindex(container: MedusaContainer, productIds: string[] | "all") {
  if (productIds === "all") fullPending = true
  else productIds.filter(Boolean).forEach((id) => pending.add(id))
  if (timer) return
  timer = setTimeout(() => {
    timer = null
    void flush(container)
  }, DELAY_MS)
}

async function flush(container: MedusaContainer) {
  if (running) await running.catch(() => {})
  const ids = [...pending]
  const full = fullPending
  pending = new Set()
  fullPending = false
  if (!full && !ids.length) return
  running = (async () => {
    try {
      if (full) await rebuildSearchIndex(container)
      else await reindexProducts(container, ids)
    } catch (e) {
      container.resolve(ContainerRegistrationKeys.LOGGER).warn(`Search reindex failed (the scheduled rebuild will retry): ${(e as Error).message}`)
    }
  })()
  await running
  running = null
}
