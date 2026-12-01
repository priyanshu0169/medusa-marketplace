import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20261116062907 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`create table if not exists "business_verification" ("id" text not null, "customer_id" text not null, "legal_name" text not null, "gstin" text not null, "state_code" text not null, "status" text check ("status" in ('pending', 'approved', 'rejected')) not null default 'pending', "note" text null, "reviewed_by" text null, "reviewed_at" timestamptz null, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "business_verification_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_business_verification_customer_id" ON "business_verification" ("customer_id") WHERE deleted_at IS NULL;`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_business_verification_deleted_at" ON "business_verification" ("deleted_at") WHERE deleted_at IS NULL;`);
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "business_verification" cascade;`);
  }

}
