import { Migration } from "@medusajs/framework/mikro-orm/migrations"

/**
 * Product search read model (D11, docs/SEARCH_SPIKE.md): extensions, the per-product document table and the catalog
 * vocabulary used for typo correction. Hand-written: the columns (tsvector, arrays) are outside Medusa's model DSL.
 * The tables hold derived data only; `npm run search:reindex` rebuilds them from Medusa's tables at any time.
 */
export class Migration20261117120000 extends Migration {
  override async up(): Promise<void> {
    // Trusted extensions: the database owner may create them (local PostgreSQL, Compose image, Neon).
    this.addSql(`create extension if not exists pg_trgm;`)
    this.addSql(`create extension if not exists unaccent;`)
    this.addSql(`create extension if not exists fuzzystrmatch;`)

    this.addSql(`create table if not exists "product_search" (
      "product_id" text not null primary key,
      "handle" text not null,
      "title" text not null,
      "description" text null,
      "thumbnail" text null,
      "product_created_at" timestamptz not null,
      "brand_id" text null,
      "brand_name" text null,
      "brand_slug" text null,
      "vendor_id" text null,
      "vendor_code" text null,
      "vendor_name" text null,
      "category_id" text null,
      "category_ids" text[] not null default '{}',
      "category_names" text[] not null default '{}',
      "category_handles" text[] not null default '{}',
      "channel_ids" text[] not null default '{}',
      "currency_code" text not null,
      "min_price" numeric not null,
      "max_price" numeric not null,
      "available" integer not null default 0,
      "in_stock" boolean not null default false,
      "variant_count" integer not null default 1,
      "default_variant_id" text null,
      "attributes" jsonb not null default '{}'::jsonb,
      "rating" numeric(3,2) not null default 0,
      "review_count" integer not null default 0,
      "sales_count" integer not null default 0,
      "document" tsvector not null,
      "indexed_at" timestamptz not null default now()
    );`)
    this.addSql(`create unique index if not exists "IDX_product_search_handle" on "product_search" ("handle");`)
    this.addSql(`create index if not exists "IDX_product_search_document" on "product_search" using gin ("document");`)
    this.addSql(`create index if not exists "IDX_product_search_title_trgm" on "product_search" using gin ("title" gin_trgm_ops);`)
    this.addSql(`create index if not exists "IDX_product_search_categories" on "product_search" using gin ("category_ids");`)
    this.addSql(`create index if not exists "IDX_product_search_channels" on "product_search" using gin ("channel_ids");`)
    this.addSql(`create index if not exists "IDX_product_search_attributes" on "product_search" using gin ("attributes" jsonb_path_ops);`)
    this.addSql(`create index if not exists "IDX_product_search_price" on "product_search" ("min_price");`)
    this.addSql(`create index if not exists "IDX_product_search_rating" on "product_search" ("rating");`)
    this.addSql(`create index if not exists "IDX_product_search_sales" on "product_search" ("sales_count");`)
    this.addSql(`create index if not exists "IDX_product_search_created" on "product_search" ("product_created_at");`)
    this.addSql(`create index if not exists "IDX_product_search_vendor" on "product_search" ("vendor_code");`)
    this.addSql(`create index if not exists "IDX_product_search_brand" on "product_search" ("brand_slug");`)

    this.addSql(`create table if not exists "search_vocabulary" (
      "word" text not null primary key,
      "frequency" integer not null default 1
    );`)
    this.addSql(`create index if not exists "IDX_search_vocabulary_trgm" on "search_vocabulary" using gin ("word" gin_trgm_ops);`)
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "search_vocabulary" cascade;`)
    this.addSql(`drop table if exists "product_search" cascade;`)
  }
}
