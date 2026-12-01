import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20261116062906 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table if exists "product_moderation" drop constraint if exists "product_moderation_product_id_unique";`);
    this.addSql(`alter table if exists "product_attribute_value" drop constraint if exists "product_attribute_value_product_id_attribute_definition_id_unique";`);
    this.addSql(`alter table if exists "generated_image" drop constraint if exists "generated_image_key_unique";`);
    this.addSql(`alter table if exists "category_meta" drop constraint if exists "category_meta_category_id_unique";`);
    this.addSql(`alter table if exists "brand" drop constraint if exists "brand_slug_unique";`);
    this.addSql(`alter table if exists "attribute_definition" drop constraint if exists "attribute_definition_category_id_key_unique";`);
    this.addSql(`create table if not exists "attribute_definition" ("id" text not null, "category_id" text not null, "key" text not null, "label" text not null, "type" text check ("type" in ('text', 'number', 'boolean', 'enum')) not null, "unit" text null, "options" jsonb null, "is_required" boolean not null default false, "is_filterable" boolean not null default false, "sort" integer not null default 0, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "attribute_definition_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_attribute_definition_category_id" ON "attribute_definition" ("category_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_attribute_definition_deleted_at" ON "attribute_definition" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_attribute_definition_category_id_key_unique" ON "attribute_definition" ("category_id", "key") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "brand" ("id" text not null, "name" text not null, "slug" text not null, "description" text null, "is_active" boolean not null default true, "metadata" jsonb null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "brand_pkey" primary key ("id"));`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_brand_slug_unique" ON "brand" ("slug") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_brand_deleted_at" ON "brand" ("deleted_at") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "category_meta" ("id" text not null, "category_id" text not null, "hsn_code" text null, "gst_rate_bps" integer not null default 1800, "is_featured" boolean not null default false, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "category_meta_pkey" primary key ("id"));`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_category_meta_category_id_unique" ON "category_meta" ("category_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_category_meta_deleted_at" ON "category_meta" ("deleted_at") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "generated_image" ("id" text not null, "key" text not null, "file_id" text not null, "url" text not null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "generated_image_pkey" primary key ("id"));`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_generated_image_key_unique" ON "generated_image" ("key") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_generated_image_deleted_at" ON "generated_image" ("deleted_at") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "product_attribute_value" ("id" text not null, "product_id" text not null, "attribute_definition_id" text not null, "value_text" text null, "value_number" real null, "value_boolean" boolean null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "product_attribute_value_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_product_attribute_value_product_id" ON "product_attribute_value" ("product_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_product_attribute_value_attribute_definition_id" ON "product_attribute_value" ("attribute_definition_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_product_attribute_value_deleted_at" ON "product_attribute_value" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_product_attribute_value_product_id_attribute_definition_id_unique" ON "product_attribute_value" ("product_id", "attribute_definition_id") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "product_moderation" ("id" text not null, "product_id" text not null, "vendor_id" text null, "status" text check ("status" in ('draft', 'pending', 'approved', 'rejected', 'changes_requested')) not null default 'pending', "reason" text null, "submitted_at" timestamptz null, "reviewed_at" timestamptz null, "reviewed_by" text null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "product_moderation_pkey" primary key ("id"));`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_product_moderation_product_id_unique" ON "product_moderation" ("product_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_product_moderation_vendor_id" ON "product_moderation" ("vendor_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_product_moderation_deleted_at" ON "product_moderation" ("deleted_at") WHERE deleted_at IS NULL;`);
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "attribute_definition" cascade;`);

    this.addSql(`drop table if exists "brand" cascade;`);

    this.addSql(`drop table if exists "category_meta" cascade;`);

    this.addSql(`drop table if exists "generated_image" cascade;`);

    this.addSql(`drop table if exists "product_attribute_value" cascade;`);

    this.addSql(`drop table if exists "product_moderation" cascade;`);
  }

}
