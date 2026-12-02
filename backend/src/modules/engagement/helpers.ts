import { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, MedusaError } from "@medusajs/framework/utils"
import { toCard } from "../catalog-search/engine"
import { ENGAGEMENT_MODULE } from "./index"
import EngagementModuleService from "./service"

export const resolveEngagement = (container: MedusaContainer) => container.resolve<EngagementModuleService>(ENGAGEMENT_MODULE)
const pg = (container: MedusaContainer) => container.resolve(ContainerRegistrationKeys.PG_CONNECTION) as any

/** A product visible in the channel (from the search read model), or 404. */
export async function visibleProduct(container: MedusaContainer, handle: string, channelId: string) {
  const row = (
    await pg(container).raw(`select product_id, vendor_id from product_search where handle = ? and channel_ids @> array[?]::text[]`, [handle, channelId])
  ).rows[0]
  if (!row) throw new MedusaError(MedusaError.Types.NOT_FOUND, `Product ${handle} not found`)
  return { productId: row.product_id as string, vendorId: (row.vendor_id as string | null) ?? null }
}

/** "Asha R." from a customer's names; never the email. */
export function authorName(first?: string | null, last?: string | null): string {
  const f = (first ?? "").trim()
  const l = (last ?? "").trim()
  if (!f && !l) return "NexaMart shopper"
  return [f || l, f && l ? `${l[0].toUpperCase()}.` : ""].filter(Boolean).join(" ")
}

/** True when the customer has a non-cancelled order containing the product. */
export async function hasPurchased(container: MedusaContainer, customerId: string, productId: string): Promise<boolean> {
  const r = await pg(container).raw(
    `select exists (
       select 1 from "order" o join order_item oi on oi.order_id = o.id and oi.version = o.version and oi.deleted_at is null
       join order_line_item li on li.id = oi.item_id and li.deleted_at is null
       where o.customer_id = ? and li.product_id = ? and o.deleted_at is null and o.status not in ('canceled', 'draft')
     ) as bought`,
    [customerId, productId]
  )
  return Boolean(r.rows[0].bought)
}

export type ReviewSort = "newest" | "highest" | "lowest"

/** Published reviews of a product with a summary (average, count, per-star counts). */
export async function productReviews(container: MedusaContainer, productId: string, sort: ReviewSort, page: number, limit = 10) {
  const knex = pg(container)
  const order = sort === "highest" ? "rating desc, created_at desc" : sort === "lowest" ? "rating asc, created_at desc" : "created_at desc"
  const [summary, rows] = await Promise.all([
    knex.raw(
      `select count(*)::int as count, round(avg(rating)::numeric, 1) as average,
         count(*) filter (where metadata->>'demo' = 'true')::int as demo_count,
         ${[5, 4, 3, 2, 1].map((s) => `count(*) filter (where rating = ${s})::int as s${s}`).join(", ")}
       from review where product_id = ? and status = 'published' and deleted_at is null`,
      [productId]
    ),
    knex.raw(
      `select id, rating, title, body, author_name, verified_purchase, (metadata->>'demo' = 'true') as demo, created_at, updated_at from review
       where product_id = ? and status = 'published' and deleted_at is null order by ${order}, id limit ? offset ?`,
      [productId, limit, (page - 1) * limit]
    ),
  ])
  const s = summary.rows[0]
  return {
    summary: {
      count: s.count,
      average: s.average === null ? null : Number(s.average),
      distribution: { 5: s.s5, 4: s.s4, 3: s.s3, 2: s.s2, 1: s.s1 },
      // Reviews created by the demo seed (metadata.demo), disclosed on the product page.
      demo_count: s.demo_count,
    },
    reviews: rows.rows.map(reviewView),
    page,
    pages: Math.max(1, Math.ceil(s.count / limit)),
  }
}

export const reviewView = (r: any) => ({
  id: r.id,
  rating: Number(r.rating),
  title: r.title ?? null,
  body: r.body ?? null,
  author_name: r.author_name,
  verified_purchase: Boolean(r.verified_purchase),
  /** Seeded demonstration review, not written by a real shopper. */
  demo: Boolean(r.demo ?? r.metadata?.demo),
  created_at: r.created_at,
  updated_at: r.updated_at ?? r.created_at,
})

/** Wishlist entries newest first, each with its card when the product is visible in the channel. */
export async function wishlistCards(container: MedusaContainer, customerId: string, channelId: string) {
  const r = await pg(container).raw(
    `select w.id as wishlist_id, w.product_id as saved_product_id, w.created_at as saved_at, p.title as fallback_title, p.handle as fallback_handle, ps.*
     from wishlist_item w
     left join product_search ps on ps.product_id = w.product_id and ps.channel_ids @> array[?]::text[]
     left join product p on p.id = w.product_id
     where w.customer_id = ? and w.deleted_at is null order by w.created_at desc, w.id limit 200`,
    [channelId, customerId]
  )
  return r.rows.map((row: any) =>
    row.handle
      ? { product_id: row.saved_product_id, saved_at: row.saved_at, available: true, product: toCard(row) }
      : {
          product_id: row.saved_product_id,
          saved_at: row.saved_at,
          available: false,
          product: { id: row.saved_product_id, handle: row.fallback_handle ?? null, title: row.fallback_title ?? "Product removed" },
        }
  )
}
