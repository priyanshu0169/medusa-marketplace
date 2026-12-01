import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { Modules } from "@medusajs/framework/utils"
import { categoryChain } from "../../../../modules/catalog-ext/rules/attributes"
import { listVisibleProducts, requestChannelIds } from "../catalog-helpers"

type Node = {
  id: string
  name: string
  handle: string
  parent_category_id: string | null
  rank: number
  product_count: number
  children: Node[]
}

/**
 * The active, public category tree. Each node counts the approved products visible in the request's channel,
 * in that category and its descendants.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const channelIds = requestChannelIds(req)
  const categories = await req.scope.resolve(Modules.PRODUCT).listProductCategories(
    { is_active: true, is_internal: false },
    { select: ["id", "name", "handle", "parent_category_id", "rank"], take: 5000 }
  )
  const byId = new Map(categories.map((c) => [c.id, { id: c.id, parent_category_id: c.parent_category_id ?? null }]))
  const counts = new Map<string, number>()
  for (const p of await listVisibleProducts(req, channelIds)) {
    // A product counts once per node even if it sits in two categories under the same ancestor.
    const nodes = new Set((p.categories ?? []).flatMap((c: any) => categoryChain(c.id, byId)))
    for (const id of nodes) counts.set(id as string, (counts.get(id as string) ?? 0) + 1)
  }

  const nodes = new Map<string, Node>(
    categories.map((c) => [
      c.id,
      {
        id: c.id,
        name: c.name,
        handle: c.handle,
        parent_category_id: c.parent_category_id ?? null,
        rank: c.rank ?? 0,
        product_count: counts.get(c.id) ?? 0,
        children: [],
      },
    ])
  )
  const roots: Node[] = []
  for (const node of nodes.values()) {
    const parent = node.parent_category_id ? nodes.get(node.parent_category_id) : undefined
    // A child of an inactive or internal parent isn't reachable in the public tree.
    if (parent) parent.children.push(node)
    else if (!node.parent_category_id) roots.push(node)
  }
  const sort = (list: Node[]) => {
    list.sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name))
    list.forEach((n) => sort(n.children))
    return list
  }
  res.json({ categories: sort(roots) })
}
