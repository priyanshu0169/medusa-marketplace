import { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { scheduleReindex } from "../modules/catalog-search/refresh"

type Payload = { id?: string; ids?: string[] } | Array<{ id?: string }>

const ids = (data: Payload): string[] =>
  (Array.isArray(data) ? data.map((d) => d.id) : [data?.id, ...(data?.ids ?? [])]).filter((x): x is string => Boolean(x))

/**
 * Keeps the product search read model fresh: products and variants (titles, status, prices, stock settings) and
 * placed orders (stock and sales counts). Variant and order events are mapped to their products.
 */
export default async function searchIndexSubscriber({ event, container }: SubscriberArgs<Payload>) {
  const entityIds = ids(event.data)
  if (event.name.startsWith("product.")) {
    scheduleReindex(container, entityIds)
    return
  }
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  if (event.name.startsWith("product-variant.")) {
    if (event.name.endsWith(".deleted")) return scheduleReindex(container, "all")
    const { data } = await query.graph({ entity: "product_variant", fields: ["product_id"], filters: { id: entityIds } })
    scheduleReindex(container, (data as any[]).map((v) => v.product_id))
    return
  }
  if (event.name === "order.placed") {
    const { data } = await query.graph({ entity: "order", fields: ["items.product_id"], filters: { id: entityIds } })
    scheduleReindex(container, (data as any[]).flatMap((o) => (o.items ?? []).map((i: any) => i.product_id)))
  }
}

export const config: SubscriberConfig = {
  event: [
    "product.created",
    "product.updated",
    "product.deleted",
    "product-variant.created",
    "product-variant.updated",
    "product-variant.deleted",
    "order.placed",
  ],
}
