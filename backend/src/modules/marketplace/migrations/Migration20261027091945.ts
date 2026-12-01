import { Migration } from "@medusajs/framework/mikro-orm/migrations";

export class Migration20261027091945 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`alter table if exists "marketplace_order" drop constraint if exists "marketplace_order_routing_status_check";`);

    this.addSql(`alter table if exists "vendor" drop constraint if exists "vendor_status_check";`);

    this.addSql(`alter table if exists "vendor_submission" drop constraint if exists "vendor_submission_action_check";`);
    this.addSql(`alter table if exists "vendor_submission" drop constraint if exists "vendor_submission_outcome_check";`);

    this.addSql(`alter table if exists "marketplace_order" add constraint "marketplace_order_routing_status_check" check("routing_status" in ('pending', 'awaiting_vendors', 'routed', 'partially_failed', 'failed', 'needs_review'));`);

    this.addSql(`alter table if exists "vendor" add column if not exists "contact_name" text null, add column if not exists "email" text null, add column if not exists "phone" text null, add column if not exists "description" text null, add column if not exists "review_note" text null, add column if not exists "reviewed_at" timestamptz null;`);
    this.addSql(`alter table if exists "vendor" add constraint "vendor_status_check" check("status" in ('active', 'onboarding', 'rejected', 'suspended'));`);

    this.addSql(`alter table if exists "vendor_submission" add constraint "vendor_submission_action_check" check("action" in ('submit', 'lookup', 'vendor_decision'));`);
    this.addSql(`alter table if exists "vendor_submission" add constraint "vendor_submission_outcome_check" check("outcome" in ('accepted', 'rejected', 'needs_review', 'pending', 'not_found'));`);
  }

  override async down(): Promise<void> {
    this.addSql(`alter table if exists "marketplace_order" drop constraint if exists "marketplace_order_routing_status_check";`);

    this.addSql(`alter table if exists "vendor" drop constraint if exists "vendor_status_check";`);

    this.addSql(`alter table if exists "vendor_submission" drop constraint if exists "vendor_submission_action_check";`);
    this.addSql(`alter table if exists "vendor_submission" drop constraint if exists "vendor_submission_outcome_check";`);

    this.addSql(`alter table if exists "marketplace_order" add constraint "marketplace_order_routing_status_check" check("routing_status" in ('pending', 'routed', 'partially_failed', 'failed', 'needs_review'));`);

    this.addSql(`alter table if exists "vendor" drop column if exists "contact_name", drop column if exists "email", drop column if exists "phone", drop column if exists "description", drop column if exists "review_note", drop column if exists "reviewed_at";`);

    this.addSql(`alter table if exists "vendor" add constraint "vendor_status_check" check("status" in ('active', 'onboarding', 'suspended'));`);

    this.addSql(`alter table if exists "vendor_submission" add constraint "vendor_submission_action_check" check("action" in ('submit', 'lookup'));`);
    this.addSql(`alter table if exists "vendor_submission" add constraint "vendor_submission_outcome_check" check("outcome" in ('accepted', 'rejected', 'needs_review', 'not_found'));`);
  }

}
