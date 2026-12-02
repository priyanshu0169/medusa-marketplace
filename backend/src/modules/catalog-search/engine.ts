import { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import {
  applyCorrections,
  Facet,
  Fragment,
  TextMatch,
  orderClause,
  PRICE_BANDS,
  priceBandSql,
  queryWords,
  RATING_STEPS,
  SearchParams,
  textMatch,
  whereClause,
} from "./query"

/**
 * Executes product search, suggestions, homepage sections and vendor profiles against the search read model
 * (docs/SEARCH_SPIKE.md). Every query is scoped to one sales channel. Responses carry no marketplace economics.
 */

const pg = (container: MedusaContainer) => container.resolve(ContainerRegistrationKeys.PG_CONNECTION) as any

/** Card fields of a product document. */
const CARD = `product_id, handle, title, thumbnail, brand_name, brand_slug, vendor_name, vendor_code,
  category_names, category_handles, currency_code, min_price, max_price, in_stock, available, variant_count,
  default_variant_id, rating, review_count`

export type ProductCard = {
  id: string
  handle: string
  title: string
  thumbnail: string | null
  brand: { name: string; slug: string } | null
  vendor: { name: string; code: string } | null
  category: { name: string; handle: string } | null
  price: { min: number; max: number; currency_code: string }
  in_stock: boolean
  available: number
  variant_count: number
  default_variant_id: string | null
  rating: number
  review_count: number
}

export function toCard(r: any): ProductCard {
  const names: string[] = r.category_names ?? []
  const handles: string[] = r.category_handles ?? []
  return {
    id: r.product_id,
    handle: r.handle,
    title: r.title,
    thumbnail: r.thumbnail ?? null,
    brand: r.brand_slug ? { name: r.brand_name, slug: r.brand_slug } : null,
    vendor: r.vendor_code ? { name: r.vendor_name, code: r.vendor_code } : null,
    category: names.length ? { name: names[names.length - 1], handle: handles[handles.length - 1] } : null,
    price: { min: Number(r.min_price), max: Number(r.max_price), currency_code: r.currency_code },
    in_stock: Boolean(r.in_stock),
    available: Number(r.available),
    variant_count: Number(r.variant_count),
    default_variant_id: r.default_variant_id ?? null,
    rating: Number(r.rating),
    review_count: Number(r.review_count),
  }
}

/** Corrects each query word against the catalog vocabulary (exact word, else the closest one). */
const CORRECT_SQL = `
select t.n, coalesce(
  (select v.word from search_vocabulary v where v.word = unaccent(t.word)),
  (select v.word from search_vocabulary v
    where t.word !~ '^[0-9]+$' and ((length(t.word) >= 4 and levenshtein(v.word, unaccent(t.word)) <= 2) or similarity(v.word, unaccent(t.word)) > 0.2)
    order by levenshtein(v.word, unaccent(t.word)), similarity(v.word, unaccent(t.word)) desc, v.frequency desc, v.word limit 1)
) as corrected
from unnest(?::text[]) with ordinality as t(word, n) order by t.n`

async function count(knex: any, where: Fragment): Promise<number> {
  const r = await knex.raw(`select count(*)::int as n from product_search where ${where.sql}`, where.bindings)
  return Number(r.rows[0].n)
}

export type SearchResult = {
  products: ProductCard[]
  count: number
  page: number
  pages: number
  limit: number
  query: { q: string | null; corrected_query: string | null; mode: "and" | "or" | null }
  facets: Awaited<ReturnType<typeof facets>>
}

export async function searchProducts(container: MedusaContainer, params: SearchParams, channelId: string): Promise<SearchResult> {
  const knex = pg(container)
  let text: TextMatch | null = null
  let corrected: string | null = null
  let mode: "and" | "or" | null = null

  if (params.q) {
    const words = queryWords(params.q)
    if (words.length) {
      const rows = (await knex.raw(CORRECT_SQL, [words])).rows
      const fixed = applyCorrections(words, rows.map((r: any) => r.corrected))
      corrected = fixed.changed ? fixed.query : null
      text = textMatch(fixed.query, "and")
      mode = "and"
      if ((await count(knex, whereClause(params, channelId, text))) === 0) {
        text = textMatch(fixed.query, "or")
        mode = "or"
      }
    }
  }

  const where = whereClause(params, channelId, text)
  const order = orderClause(params, text)
  const offset = (params.page - 1) * params.limit
  const [total, rows, facetResult] = await Promise.all([
    count(knex, where),
    knex.raw(`select ${CARD} from product_search where ${where.sql} order by ${order.sql} limit ? offset ?`, [
      ...where.bindings,
      ...order.bindings,
      params.limit,
      offset,
    ]),
    facets(knex, params, channelId, text),
  ])
  return {
    products: rows.rows.map(toCard),
    count: total,
    page: params.page,
    pages: Math.max(1, Math.ceil(total / params.limit)),
    limit: params.limit,
    query: { q: params.q, corrected_query: corrected, mode },
    facets: facetResult,
  }
}

async function facets(knex: any, params: SearchParams, channelId: string, text: TextMatch | null) {
  const w = (exclude?: Facet) => whereClause(params, channelId, text, exclude)
  const grouped = async (column: string, nameColumn: string, exclude: Facet) => {
    const f = w(exclude)
    const r = await knex.raw(
      `select ${column} as value, max(${nameColumn}) as label, count(*)::int as count from product_search
       where ${f.sql} and ${column} is not null group by ${column} order by count desc, label limit 40`,
      f.bindings
    )
    return r.rows.map((x: any) => ({ value: x.value, label: x.label, count: x.count }))
  }

  // Category navigation: children of the selected category (within it), or root categories.
  const catWhere = w()
  const categoriesQuery = knex.raw(
    `select c.handle as value, c.name as label, count(*)::int as count
     from (select category_ids from product_search where ${catWhere.sql}) hits, unnest(hits.category_ids) as cid
     join product_category c on c.id = cid and c.deleted_at is null and c.is_active and not c.is_internal
     where c.parent_category_id is not distinct from ${params.category ? `(select id from product_category where handle = ? and deleted_at is null limit 1)` : `null`}
     group by c.handle, c.name, c.rank order by c.rank, c.name`,
    [...catWhere.bindings, ...(params.category ? [params.category] : [])]
  )

  const priceWhere = w("price")
  const priceQuery = knex.raw(
    `select ${priceBandSql()} as band, count(*)::int as count from product_search where ${priceWhere.sql} group by 1`,
    priceWhere.bindings
  )
  const ratingWhere = w("rating")
  const ratingQuery = knex.raw(
    `select ${RATING_STEPS.map((s) => `count(*) filter (where rating >= ${s})::int as r${s}`).join(", ")} from product_search where ${ratingWhere.sql}`,
    ratingWhere.bindings
  )
  const stockWhere = w("in_stock")
  const stockQuery = knex.raw(
    `select count(*) filter (where in_stock)::int as in_stock, count(*)::int as total from product_search where ${stockWhere.sql}`,
    stockWhere.bindings
  )

  // Filterable attributes of the selected category and its ancestors.
  const attributeDefs = params.category
    ? (
        await knex.raw(
          `with recursive chain as (
             select id, parent_category_id from product_category where handle = ? and deleted_at is null
             union all select c.id, c.parent_category_id from product_category c join chain on c.id = chain.parent_category_id)
           select ad.key, ad.label, ad.type, ad.unit from attribute_definition ad join chain on chain.id = ad.category_id
           where ad.is_filterable and ad.deleted_at is null order by ad.sort, ad.key`,
          [params.category]
        )
      ).rows
    : []

  const [brands, vendors, categories, price, rating, stock, ...attributeValues] = await Promise.all([
    grouped("brand_slug", "brand_name", "brand"),
    grouped("vendor_code", "vendor_name", "vendor"),
    categoriesQuery,
    priceQuery,
    ratingQuery,
    stockQuery,
    ...attributeDefs.map((d: any) => {
      const f = w(`attr.${d.key}`)
      return knex.raw(
        `select attributes ->> ? as value, count(*)::int as count from product_search
         where ${f.sql} and (attributes ->> ?) is not null group by 1 order by count desc, value limit 30`,
        [d.key, ...f.bindings, d.key]
      )
    }),
  ])

  const bandCounts = new Map(price.rows.map((r: any) => [r.band, r.count]))
  const sortValues = (type: string, rows: any[]) =>
    type === "number" ? [...rows].sort((a, b) => Number(a.value) - Number(b.value)) : rows
  return {
    categories: categories.rows,
    brands,
    vendors,
    price: PRICE_BANDS.map((b) => ({ value: b.key, label: b.label, min: b.min, max: b.max, count: bandCounts.get(b.key) ?? 0 })),
    rating: RATING_STEPS.map((s) => ({ value: s, label: `${s} stars & up`, count: rating.rows[0][`r${s}`] })),
    availability: { in_stock: stock.rows[0].in_stock, total: stock.rows[0].total },
    attributes: attributeDefs.map((d: any, i: number) => ({
      key: d.key,
      label: d.label,
      type: d.type,
      unit: d.unit ?? null,
      values: sortValues(d.type, attributeValues[i].rows),
    })),
  }
}

/** Typeahead: search terms by prefix, matching products and categories, all within the channel. */
export async function suggestions(container: MedusaContainer, q: string, channelId: string) {
  const knex = pg(container)
  const term = q.trim().toLowerCase().slice(0, 60)
  if (term.length < 2) return { terms: [], products: [], categories: [] }
  const like = `%${term.replace(/[%_\\]/g, (c) => "\\" + c)}%`
  const prefix = queryWords(term).map((w) => w.replace(/[^\p{L}\p{M}\p{N}]/gu, "")).filter(Boolean)
  const tsPrefix = prefix.map((w) => `${w}:*`).join(" & ")
  const [terms, products, categories] = await Promise.all([
    knex.raw(`select word from search_vocabulary where word like ? order by frequency desc, length(word), word limit 6`, [
      `${prefix[prefix.length - 1] ?? term}%`,
    ]),
    knex.raw(
      `select ${CARD} from product_search where channel_ids @> array[?]::text[]
       and (title ilike ? ${tsPrefix ? `or document @@ to_tsquery('english', unaccent(?))` : ""})
       order by (title ilike ?) desc, sales_count desc, product_id limit 5`,
      [channelId, like, ...(tsPrefix ? [tsPrefix] : []), like]
    ),
    knex.raw(
      `select c.handle, c.name, count(ps.product_id)::int as count from product_category c
       join product_search ps on ps.category_ids @> array[c.id]::text[] and ps.channel_ids @> array[?]::text[]
       where c.deleted_at is null and c.is_active and not c.is_internal and c.name ilike ?
       group by c.handle, c.name order by count desc, c.name limit 4`,
      [channelId, like]
    ),
  ])
  return {
    terms: terms.rows.map((r: any) => r.word),
    products: products.rows.map(toCard),
    categories: categories.rows.map((r: any) => ({ handle: r.handle, name: r.name, count: r.count })),
  }
}

/** Homepage sections for a channel. Empty sections are returned empty and left out by the storefront. */
/** Gives each category tile the first of its candidate images not already shown by an earlier tile (a parent and its
 * subcategory often share a best seller). Falls back to the first candidate when all are taken. */
export function distinctImages<T extends { images?: string[] | null }>(rows: T[]): Array<T & { image: string | null }> {
  const used = new Set<string>()
  return rows.map((r) => {
    const candidates = r.images ?? []
    const image = candidates.find((i) => !used.has(i)) ?? candidates[0] ?? null
    if (image) used.add(image)
    return { ...r, image }
  })
}

export async function homeSections(container: MedusaContainer, channelId: string) {
  const knex = pg(container)
  const cards = (order: string, extra = "") =>
    knex.raw(`select ${CARD} from product_search where channel_ids @> array[?]::text[] ${extra} order by ${order} limit 10`, [channelId])
  const [featured, bestSellers, newArrivals, topRated, vendors] = await Promise.all([
    knex.raw(
      `with cats as (
         select c.id, c.handle, c.name, c.rank, coalesce(m.is_featured, false) as featured, c.parent_category_id
         from product_category c left join category_meta m on m.category_id = c.id and m.deleted_at is null
         where c.deleted_at is null and c.is_active and not c.is_internal)
       select cats.handle, cats.name, count(ps.product_id)::int as count,
         (array_agg(ps.thumbnail order by ps.sales_count desc, ps.product_id) filter (where ps.thumbnail is not null))[1:5] as images
       from cats join product_search ps on ps.category_ids @> array[cats.id]::text[] and ps.channel_ids @> array[?]::text[]
       where cats.featured or (not exists (select 1 from cats c2 where c2.featured) and cats.parent_category_id is null)
       group by cats.handle, cats.name, cats.rank order by cats.rank, cats.name limit 12`,
      [channelId]
    ),
    cards(`sales_count desc, rating desc, product_id`),
    cards(`product_created_at desc, product_id`),
    cards(`rating desc, review_count desc, product_id`, `and review_count >= 3`),
    knex.raw(
      `select ps.vendor_code as code, max(ps.vendor_name) as name, count(*)::int as product_count,
         (select round(avg(r.rating)::numeric, 2) from review r where r.vendor_id = max(ps.vendor_id) and r.status = 'published' and r.deleted_at is null) as rating,
         (select count(*)::int from review r where r.vendor_id = max(ps.vendor_id) and r.status = 'published' and r.deleted_at is null) as review_count
       from product_search ps where ps.channel_ids @> array[?]::text[] and ps.vendor_code is not null
       group by ps.vendor_code order by rating desc nulls last, product_count desc, ps.vendor_code limit 8`,
      [channelId]
    ),
  ])
  return {
    featured_categories: distinctImages(featured.rows).map((r: any) => ({ handle: r.handle, name: r.name, count: r.count, image: r.image })),
    best_sellers: bestSellers.rows.map(toCard),
    new_arrivals: newArrivals.rows.map(toCard),
    top_rated: topRated.rows.map(toCard),
    featured_vendors: vendors.rows.map((r: any) => ({
      code: r.code,
      name: r.name,
      product_count: r.product_count,
      rating: r.rating === null ? null : Number(r.rating),
      review_count: r.review_count,
    })),
  }
}

/** Public profile of an active vendor (null otherwise), with ratings and its catalog in the channel. */
export async function vendorProfile(container: MedusaContainer, code: string, channelId: string) {
  const knex = pg(container)
  const v = (
    await knex.raw(`select id, code, name, description, metadata, created_at from vendor where code = ? and status = 'active' and deleted_at is null`, [code])
  ).rows[0]
  if (!v) return null
  const [ratings, products, categories] = await Promise.all([
    knex.raw(
      `select round(avg(rating)::numeric, 2) as rating, count(*)::int as review_count from review where vendor_id = ? and status = 'published' and deleted_at is null`,
      [v.id]
    ),
    knex.raw(`select count(*)::int as n from product_search where vendor_code = ? and channel_ids @> array[?]::text[]`, [code, channelId]),
    knex.raw(
      `select category_names[array_length(category_names, 1)] as name, category_handles[array_length(category_handles, 1)] as handle, count(*)::int as count
       from product_search where vendor_code = ? and channel_ids @> array[?]::text[] and array_length(category_names, 1) > 0
       group by 1, 2 order by count desc, name limit 6`,
      [code, channelId]
    ),
  ])
  const meta = v.metadata ?? {}
  return {
    code: v.code,
    name: v.name,
    description: v.description ?? null,
    city: typeof meta.city === "string" ? meta.city : null,
    state: typeof meta.state === "string" ? meta.state : null,
    member_since: v.created_at,
    rating: ratings.rows[0].rating === null ? null : Number(ratings.rows[0].rating),
    review_count: ratings.rows[0].review_count,
    product_count: products.rows[0].n,
    top_categories: categories.rows,
  }
}
