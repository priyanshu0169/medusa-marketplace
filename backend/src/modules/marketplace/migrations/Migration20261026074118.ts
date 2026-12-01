import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20261026074118 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table if exists "vendor_suborder" drop constraint if exists "vendor_suborder_order_id_vendor_id_unique";`);
    this.addSql(`alter table if exists "vendor_suborder" drop constraint if exists "vendor_suborder_idempotency_key_unique";`);
    this.addSql(`alter table if exists "vendor" drop constraint if exists "vendor_code_unique";`);
    this.addSql(`alter table if exists "tenant_config" drop constraint if exists "tenant_config_slug_unique";`);
    this.addSql(`alter table if exists "marketplace_order" drop constraint if exists "marketplace_order_order_id_unique";`);
    this.addSql(`create table if not exists "marketplace_order" ("id" text not null, "order_id" text not null, "order_display_id" integer null, "customer_id" text null, "buyer_email" text null, "channel" text null, "tenant_slug" text null, "currency_code" text not null, "buyer_total" numeric not null, "vendor_payout_total" numeric not null, "marketplace_fee_total" numeric not null, "routing_status" text check ("routing_status" in ('pending', 'routed', 'partially_failed', 'failed', 'needs_review')) not null default 'pending', "raw_buyer_total" jsonb not null, "raw_vendor_payout_total" jsonb not null, "raw_marketplace_fee_total" jsonb not null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "marketplace_order_pkey" primary key ("id"));`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_marketplace_order_order_id_unique" ON "marketplace_order" ("order_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_marketplace_order_deleted_at" ON "marketplace_order" ("deleted_at") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "tenant_config" ("id" text not null, "slug" text not null, "name" text not null, "tagline" text null, "logo_text" text not null, "primary_color" text not null, "accent_color" text not null, "enabled_channels" text[] not null, "default_channel" text not null, "is_default" boolean not null default false, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "tenant_config_pkey" primary key ("id"));`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_tenant_config_slug_unique" ON "tenant_config" ("slug") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_tenant_config_deleted_at" ON "tenant_config" ("deleted_at") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "vendor" ("id" text not null, "code" text not null, "name" text not null, "status" text check ("status" in ('active', 'onboarding', 'suspended')) not null default 'active', "adapter_type" text not null, "integration_type" text not null, "supported_capabilities" text[] not null, "commission_rate" real not null default 0.1, "adapter_config" jsonb not null default '{}', "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "vendor_pkey" primary key ("id"));`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_vendor_code_unique" ON "vendor" ("code") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_vendor_deleted_at" ON "vendor" ("deleted_at") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "vendor_offer" ("id" text not null, "vendor_sku" text not null, "reference_price" numeric not null, "active" boolean not null default true, "vendor_id" text not null, "raw_reference_price" jsonb not null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "vendor_offer_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_vendor_offer_vendor_id" ON "vendor_offer" ("vendor_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_vendor_offer_deleted_at" ON "vendor_offer" ("deleted_at") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "vendor_suborder" ("id" text not null, "order_id" text not null, "reference" text not null, "idempotency_key" text not null, "status" text check ("status" in ('pending', 'accepted', 'rejected', 'needs_review')) not null default 'pending', "external_order_id" text null, "status_message" text null, "currency_code" text not null, "subtotal" numeric not null, "vendor_payout" numeric not null, "marketplace_fee" numeric not null, "vendor_id" text not null, "raw_subtotal" jsonb not null, "raw_vendor_payout" jsonb not null, "raw_marketplace_fee" jsonb not null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "vendor_suborder_pkey" primary key ("id"));`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_vendor_suborder_idempotency_key_unique" ON "vendor_suborder" ("idempotency_key") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_vendor_suborder_vendor_id" ON "vendor_suborder" ("vendor_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_vendor_suborder_deleted_at" ON "vendor_suborder" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_vendor_suborder_order_id_vendor_id_unique" ON "vendor_suborder" ("order_id", "vendor_id") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "vendor_submission" ("id" text not null, "attempt" integer not null, "action" text check ("action" in ('submit', 'lookup')) not null, "idempotency_key" text not null, "outcome" text check ("outcome" in ('accepted', 'rejected', 'needs_review', 'not_found')) not null, "external_order_id" text null, "message" text null, "request_payload" jsonb null, "suborder_id" text not null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "vendor_submission_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_vendor_submission_suborder_id" ON "vendor_submission" ("suborder_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_vendor_submission_deleted_at" ON "vendor_submission" ("deleted_at") WHERE deleted_at IS NULL;`);

    this.addSql(`create table if not exists "vendor_suborder_item" ("id" text not null, "line_item_id" text not null, "product_title" text not null, "variant_id" text not null, "vendor_offer_id" text not null, "vendor_sku" text not null, "quantity" integer not null, "unit_price" numeric not null, "reference_price" numeric not null, "commission_rate" real not null, "line_total" numeric not null, "vendor_payout" numeric not null, "marketplace_fee" numeric not null, "suborder_id" text not null, "raw_unit_price" jsonb not null, "raw_reference_price" jsonb not null, "raw_line_total" jsonb not null, "raw_vendor_payout" jsonb not null, "raw_marketplace_fee" jsonb not null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "vendor_suborder_item_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_vendor_suborder_item_suborder_id" ON "vendor_suborder_item" ("suborder_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_vendor_suborder_item_deleted_at" ON "vendor_suborder_item" ("deleted_at") WHERE deleted_at IS NULL;`);

    this.addSql(`alter table if exists "vendor_offer" add constraint "vendor_offer_vendor_id_foreign" foreign key ("vendor_id") references "vendor" ("id") on update cascade;`);

    this.addSql(`alter table if exists "vendor_suborder" add constraint "vendor_suborder_vendor_id_foreign" foreign key ("vendor_id") references "vendor" ("id") on update cascade;`);

    this.addSql(`alter table if exists "vendor_submission" add constraint "vendor_submission_suborder_id_foreign" foreign key ("suborder_id") references "vendor_suborder" ("id") on update cascade on delete cascade;`);

    this.addSql(`alter table if exists "vendor_suborder_item" add constraint "vendor_suborder_item_suborder_id_foreign" foreign key ("suborder_id") references "vendor_suborder" ("id") on update cascade on delete cascade;`);
  }

  override async down(): Promise<void> {
    this.addSql(`alter table if exists "vendor_offer" drop constraint if exists "vendor_offer_vendor_id_foreign";`);

    this.addSql(`alter table if exists "vendor_suborder" drop constraint if exists "vendor_suborder_vendor_id_foreign";`);

    this.addSql(`alter table if exists "vendor_submission" drop constraint if exists "vendor_submission_suborder_id_foreign";`);

    this.addSql(`alter table if exists "vendor_suborder_item" drop constraint if exists "vendor_suborder_item_suborder_id_foreign";`);

    this.addSql(`drop table if exists "marketplace_order" cascade;`);

    this.addSql(`drop table if exists "tenant_config" cascade;`);

    this.addSql(`drop table if exists "vendor" cascade;`);

    this.addSql(`drop table if exists "vendor_offer" cascade;`);

    this.addSql(`drop table if exists "vendor_suborder" cascade;`);

    this.addSql(`drop table if exists "vendor_submission" cascade;`);

    this.addSql(`drop table if exists "vendor_suborder_item" cascade;`);
  }

}
