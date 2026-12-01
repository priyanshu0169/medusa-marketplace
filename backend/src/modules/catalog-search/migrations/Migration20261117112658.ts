import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20261117112658 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`create table if not exists "search_index_state" ("id" text not null, "last_full_rebuild_at" timestamptz null, "documents" integer not null default 0, "vocabulary_words" integer not null default 0, "created_at" timestamptz not null default now(), "updated_at" timestamptz not null default now(), "deleted_at" timestamptz null, constraint "search_index_state_pkey" primary key ("id"));`);
    this.addSql(`CREATE INDEX IF NOT EXISTS "IDX_search_index_state_deleted_at" ON "search_index_state" ("deleted_at") WHERE deleted_at IS NULL;`);
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "search_index_state" cascade;`);
  }

}
