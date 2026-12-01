import { ExecArgs } from "@medusajs/framework/types"
import { seedMarketplace } from "./seed-marketplace"

export default async function seedDemoData({ container }: ExecArgs) {
  await seedMarketplace(container)
}
