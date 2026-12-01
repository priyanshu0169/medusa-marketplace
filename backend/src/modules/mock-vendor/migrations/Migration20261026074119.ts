import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20261026074119 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table if exists "mock_vendor_order" drop constraint if exists "mock_vendor_order_vendor_id_idempotency_key_unique";`);
    this.addSql(`create table if not exists "mock_vendor_order" ("id" text not null, "vendor_id" text not null, "idempotency_key" text not null, "external_order_id" text not null, "status" text check ("status" in ('accepted', 'rejected')) not null, "message" text null, "payload" jsonb not null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "mock_vendor_order_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_mock_vendor_order_deleted_at" ON "mock_vendor_order" ("deleted_at") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE UNIQUE INDEX IF NOT EXISTS "IDX_mock_vendor_order_vendor_id_idempotency_key_unique" ON "mock_vendor_order" ("vendor_id", "idempotency_key") WHERE deleted_at IS NULL;`);
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "mock_vendor_order" cascade;`);
  }

}
