import { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { SEARCH_MODULE } from "./index"
import SearchModuleService from "./service"

/**
 * Builds the product search read model from Medusa's tables in SQL (docs/SEARCH_SPIKE.md).
 *
 * A product has a document when it is published, not deleted, priced in the store's default currency and either has
 * no owning vendor (legacy data) or an active one. Everything else is removed from the read model. The SQL reads
 * Medusa's own tables (product, variant, price, inventory, category, sales channel, order) and the marketplace,
 * catalog-ext and engagement tables; a Medusa upgrade that renames them must update this file.
 */

const UPSERT = `
with recursive
target as (
  select p.id from product p where ?::text[] is null or p.id = any(?::text[])
),
paths as (
  select c.id, array[c.id]::text[] as ids, array[c.name]::text[] as names, array[c.handle]::text[] as handles
  from product_category c where c.deleted_at is null and c.parent_category_id is null and c.is_active and not c.is_internal
  union all
  select c.id, p.ids || c.id::text, p.names || c.name::text, p.handles || c.handle::text
  from product_category c join paths p on c.parent_category_id = p.id
  where c.deleted_at is null and c.is_active and not c.is_internal
),
visible as (
  select p.* from product p join target t on t.id = p.id
  where p.deleted_at is null and p.status = 'published'
    and not exists (
      select 1 from product_product_marketplace_vendor pv join vendor v on v.id = pv.vendor_id
      where pv.product_id = p.id and pv.deleted_at is null and (v.status <> 'active' or v.deleted_at is not null)
    )
),
variants as (
  select v.product_id, v.id, v.manage_inventory, v.allow_backorder,
    row_number() over (partition by v.product_id order by v.variant_rank nulls last, v.created_at, v.id) as rn
  from product_variant v join visible p on p.id = v.product_id where v.deleted_at is null
),
prices as (
  select va.product_id, min(pr.amount) as min_price, max(pr.amount) as max_price
  from variants va
  join product_variant_price_set vps on vps.variant_id = va.id and vps.deleted_at is null
  join price pr on pr.price_set_id = vps.price_set_id and pr.deleted_at is null and pr.currency_code = ?
    and pr.price_list_id is null and pr.rules_count = 0
  group by va.product_id
),
stock as (
  select va.product_id,
    sum(case when not va.manage_inventory then 9999 else greatest(coalesce(lv.available, 0), 0) end)::int as available,
    bool_or(not va.manage_inventory or va.allow_backorder or coalesce(lv.available, 0) > 0) as in_stock
  from variants va
  left join (
    select pvi.variant_id, sum(il.stocked_quantity - il.reserved_quantity) as available
    from product_variant_inventory_item pvi
    join inventory_level il on il.inventory_item_id = pvi.inventory_item_id and il.deleted_at is null
    where pvi.deleted_at is null group by pvi.variant_id
  ) lv on lv.variant_id = va.id
  group by va.product_id
),
variant_summary as (
  select product_id, count(*)::int as variant_count, max(case when rn = 1 then id end) as default_variant_id
  from variants group by product_id
),
cats as (
  select pcp.product_id,
    (array_agg(pa.id order by array_length(pa.ids, 1) desc, pa.id))[1] as category_id
  from product_category_product pcp join visible p on p.id = pcp.product_id join paths pa on pa.id = pcp.product_category_id
  group by pcp.product_id
),
cat_all as (
  select pcp.product_id, array_agg(distinct a) as category_ids
  from product_category_product pcp join visible p on p.id = pcp.product_id
  join paths pa on pa.id = pcp.product_category_id, unnest(pa.ids) a
  group by pcp.product_id
),
attrs as (
  select pav.product_id,
    jsonb_object_agg(ad.key, case when pav.value_number is not null then to_jsonb(pav.value_number)
      when pav.value_boolean is not null then to_jsonb(pav.value_boolean) else to_jsonb(pav.value_text) end) as attributes,
    string_agg(coalesce(pav.value_text, ''), ' ') as attr_text
  from product_attribute_value pav join visible p on p.id = pav.product_id
  join attribute_definition ad on ad.id = pav.attribute_definition_id and ad.deleted_at is null
  where pav.deleted_at is null group by pav.product_id
),
ratings as (
  select r.product_id, round(avg(r.rating)::numeric, 2) as rating, count(*)::int as review_count
  from review r join visible p on p.id = r.product_id
  where r.deleted_at is null and r.status = 'published' group by r.product_id
),
sales as (
  select li.product_id, sum(oi.quantity)::int as sales_count
  from order_line_item li join visible p on p.id = li.product_id
  join order_item oi on oi.item_id = li.id and oi.deleted_at is null
  join "order" o on o.id = oi.order_id and oi.version = o.version and o.deleted_at is null and o.status not in ('canceled', 'draft')
  where li.deleted_at is null group by li.product_id
),
docs as (
  select p.id as product_id, p.handle, p.title, p.description, p.thumbnail, p.created_at as product_created_at,
    b.id as brand_id, b.name as brand_name, b.slug as brand_slug,
    ve.id as vendor_id, ve.code as vendor_code, ve.name as vendor_name,
    c.category_id, coalesce(ca.category_ids, '{}') as category_ids,
    coalesce(pa.names, '{}') as category_names, coalesce(pa.handles, '{}') as category_handles,
    coalesce((select array_agg(psc.sales_channel_id order by psc.sales_channel_id) from product_sales_channel psc
      where psc.product_id = p.id and psc.deleted_at is null), '{}') as channel_ids,
    ?::text as currency_code, pr.min_price, pr.max_price,
    coalesce(st.available, 0) as available, coalesce(st.in_stock, false) as in_stock,
    coalesce(vs.variant_count, 1) as variant_count, vs.default_variant_id,
    coalesce(a.attributes, '{}'::jsonb) as attributes,
    coalesce(rt.rating, 0) as rating, coalesce(rt.review_count, 0) as review_count, coalesce(sa.sales_count, 0) as sales_count,
    setweight(to_tsvector('english', unaccent(coalesce(p.title, ''))), 'A') ||
    setweight(to_tsvector('english', unaccent(coalesce(b.name, '') || ' ' || coalesce(array_to_string(pa.names, ' '), ''))), 'B') ||
    setweight(to_tsvector('english', unaccent(coalesce(a.attr_text, '') || ' ' || coalesce(ve.name, ''))), 'C') ||
    setweight(to_tsvector('english', unaccent(coalesce(p.description, ''))), 'D') as document
  from visible p
  join prices pr on pr.product_id = p.id
  left join stock st on st.product_id = p.id
  left join variant_summary vs on vs.product_id = p.id
  left join cats c on c.product_id = p.id
  left join cat_all ca on ca.product_id = p.id
  left join paths pa on pa.id = c.category_id
  left join attrs a on a.product_id = p.id
  left join ratings rt on rt.product_id = p.id
  left join sales sa on sa.product_id = p.id
  left join product_product_catalog_ext_brand pb on pb.product_id = p.id and pb.deleted_at is null
  left join brand b on b.id = pb.brand_id and b.deleted_at is null
  left join product_product_marketplace_vendor pv on pv.product_id = p.id and pv.deleted_at is null
  left join vendor ve on ve.id = pv.vendor_id
),
upserted as (
  insert into product_search (product_id, handle, title, description, thumbnail, product_created_at, brand_id, brand_name,
    brand_slug, vendor_id, vendor_code, vendor_name, category_id, category_ids, category_names, category_handles,
    channel_ids, currency_code, min_price, max_price, available, in_stock, variant_count, default_variant_id, attributes,
    rating, review_count, sales_count, document, indexed_at)
  select product_id, handle, title, description, thumbnail, product_created_at, brand_id, brand_name, brand_slug,
    vendor_id, vendor_code, vendor_name, category_id, category_ids, category_names, category_handles, channel_ids,
    currency_code, min_price, max_price, available, in_stock, variant_count, default_variant_id, attributes, rating,
    review_count, sales_count, document, now()
  from docs
  on conflict (product_id) do update set
    handle = excluded.handle, title = excluded.title, description = excluded.description, thumbnail = excluded.thumbnail,
    product_created_at = excluded.product_created_at, brand_id = excluded.brand_id, brand_name = excluded.brand_name,
    brand_slug = excluded.brand_slug, vendor_id = excluded.vendor_id, vendor_code = excluded.vendor_code,
    vendor_name = excluded.vendor_name, category_id = excluded.category_id, category_ids = excluded.category_ids,
    category_names = excluded.category_names, category_handles = excluded.category_handles,
    channel_ids = excluded.channel_ids, currency_code = excluded.currency_code, min_price = excluded.min_price,
    max_price = excluded.max_price, available = excluded.available, in_stock = excluded.in_stock,
    variant_count = excluded.variant_count, default_variant_id = excluded.default_variant_id,
    attributes = excluded.attributes, rating = excluded.rating, review_count = excluded.review_count,
    sales_count = excluded.sales_count, document = excluded.document, indexed_at = now()
  returning product_id
)
select product_id from upserted
`

const VOCABULARY = `
with words as (
  select lower(w) as word
  from product_search s,
    regexp_split_to_table(unaccent(coalesce(s.title, '') || ' ' || coalesce(s.brand_name, '') || ' ' ||
      array_to_string(s.category_names, ' ') || ' ' || coalesce(s.vendor_name, '') || ' ' ||
      coalesce((select string_agg(value, ' ') from jsonb_each_text(s.attributes)), '')), '[^[:alnum:]]+') w
  where length(w) >= 3 and w !~ '^[0-9]+$'
)
insert into search_vocabulary (word, frequency)
select word, count(*)::int from words group by word
`

export type IndexReport = { indexed: number; removed: number; vocabulary: number; full: boolean }

const pg = (container: MedusaContainer) => container.resolve(ContainerRegistrationKeys.PG_CONNECTION) as any

/** The store's default currency (INR for NexaMart): the currency listing prices come from. */
export async function storeCurrency(container: MedusaContainer): Promise<string> {
  const [store] = await container.resolve(Modules.STORE).listStores({}, { relations: ["supported_currencies"] })
  return (store?.supported_currencies?.find((c: any) => c.is_default)?.currency_code ?? store?.supported_currencies?.[0]?.currency_code ?? "inr").toLowerCase()
}

/**
 * Indexes the given products (or all of them), removes documents of products that are no longer visible, and
 * rebuilds the vocabulary. Safe to call concurrently: each statement is idempotent.
 */
export async function reindexProducts(container: MedusaContainer, productIds?: string[] | null): Promise<IndexReport> {
  const knex = pg(container)
  const ids = productIds === undefined || productIds === null ? null : [...new Set(productIds)].filter(Boolean)
  if (ids && !ids.length) return { indexed: 0, removed: 0, vocabulary: 0, full: false }
  const currency = await storeCurrency(container)

  return knex.transaction(async (trx: any) => {
    const upserted = await trx.raw(UPSERT, [ids, ids, currency, currency])
    const kept: string[] = upserted.rows.map((r: any) => r.product_id)
    const removed = ids
      ? await trx.raw(`delete from product_search where product_id = any(?::text[]) and not (product_id = any(?::text[]))`, [ids, kept])
      : await trx.raw(`delete from product_search where not (product_id = any(?::text[]))`, [kept])
    await trx.raw(`delete from search_vocabulary`)
    await trx.raw(VOCABULARY)
    const vocabulary = Number((await trx.raw(`select count(*)::int as n from search_vocabulary`)).rows[0].n)
    return { indexed: kept.length, removed: removed.rowCount ?? 0, vocabulary, full: !ids }
  })
}

/** Full rebuild plus bookkeeping (scheduled job, reindex script, seed). */
export async function rebuildSearchIndex(container: MedusaContainer): Promise<IndexReport> {
  const report = await reindexProducts(container, null)
  const search = container.resolve<SearchModuleService>(SEARCH_MODULE)
  const [state] = await search.listSearchIndexStates({}, { take: 1 })
  const data = { last_full_rebuild_at: new Date(), documents: report.indexed, vocabulary_words: report.vocabulary }
  if (state) await search.updateSearchIndexStates({ id: state.id, ...data })
  else await search.createSearchIndexStates(data)
  return report
}

/** Product ids of a vendor (for reindexing after a vendor status change). */
export async function vendorProductIds(container: MedusaContainer, vendorId: string): Promise<string[]> {
  const rows = await pg(container).raw(
    `select product_id from product_product_marketplace_vendor where vendor_id = ? and deleted_at is null`,
    [vendorId]
  )
  return rows.rows.map((r: any) => r.product_id)
}
