ALTER TYPE "public"."subscription_trigger" ADD VALUE IF NOT EXISTS 'moderation';--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "catalog_fixes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"submission_id" uuid NOT NULL,
	"client_key" uuid NOT NULL,
	"author_id" uuid,
	"entity_kind" text NOT NULL,
	"media_item_id" uuid,
	"season_number" integer,
	"episode_number" integer,
	"target_key" text NOT NULL,
	"anchor" jsonb,
	"field" text NOT NULL,
	"item_key" text DEFAULT '' NOT NULL,
	"op" text NOT NULL,
	"proposed_value" jsonb,
	"base_value" jsonb,
	"base_origin" text NOT NULL,
	"evidence_url" text,
	"evidence_note" text,
	"credit_opt_in" boolean DEFAULT false NOT NULL,
	"flags" text[] DEFAULT '{}' NOT NULL,
	"state" text NOT NULL,
	"review_mode" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"decision_seq" integer DEFAULT 0 NOT NULL,
	"decided_by" uuid,
	"decided_at" timestamp with time zone,
	"reason_code" text,
	"reason_note" text,
	"notified_seq" integer DEFAULT 0 NOT NULL,
	"submitted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "catalog_fixes_target_check" CHECK ("catalog_fixes"."media_item_id" IS NOT NULL AND (("catalog_fixes"."entity_kind" = 'media' AND "catalog_fixes"."season_number" IS NULL AND "catalog_fixes"."episode_number" IS NULL) OR ("catalog_fixes"."entity_kind" = 'episode' AND "catalog_fixes"."season_number" IS NOT NULL AND "catalog_fixes"."episode_number" IS NOT NULL))),
	CONSTRAINT "catalog_fixes_op_check" CHECK ("catalog_fixes"."op" IN ('set', 'add', 'remove')),
	CONSTRAINT "catalog_fixes_base_origin_check" CHECK ("catalog_fixes"."base_origin" IN ('source', 'override')),
	CONSTRAINT "catalog_fixes_state_check" CHECK ("catalog_fixes"."state" IN ('draft', 'pending', 'published', 'rejected', 'already_fixed', 'reverted', 'withdrawn', 'closed')),
	CONSTRAINT "catalog_fixes_review_mode_check" CHECK ("catalog_fixes"."review_mode" IN ('pre', 'post', 'direct')),
	CONSTRAINT "catalog_fixes_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action,
	CONSTRAINT "catalog_fixes_media_item_id_media_items_id_fk" FOREIGN KEY ("media_item_id") REFERENCES "public"."media_items"("id") ON DELETE cascade ON UPDATE no action,
	CONSTRAINT "catalog_fixes_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "catalog_overrides" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"entity_kind" text NOT NULL,
	"media_item_id" uuid,
	"season_number" integer,
	"episode_number" integer,
	"target_key" text NOT NULL,
	"anchor" jsonb,
	"field" text NOT NULL,
	"item_key" text DEFAULT '' NOT NULL,
	"op" text NOT NULL,
	"value" jsonb,
	"source_value" jsonb,
	"source_seen_at" timestamp with time zone,
	"source_changed_at" timestamp with time zone,
	"on_source_change" text NOT NULL,
	"state" text NOT NULL,
	"detached_at" timestamp with time zone,
	"detached_reason" text,
	"head_seq" integer DEFAULT 0 NOT NULL,
	"credit_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "catalog_overrides_target_check" CHECK ("catalog_overrides"."media_item_id" IS NOT NULL AND (("catalog_overrides"."entity_kind" = 'media' AND "catalog_overrides"."season_number" IS NULL AND "catalog_overrides"."episode_number" IS NULL) OR ("catalog_overrides"."entity_kind" = 'episode' AND "catalog_overrides"."season_number" IS NOT NULL AND "catalog_overrides"."episode_number" IS NOT NULL))),
	CONSTRAINT "catalog_overrides_op_check" CHECK ("catalog_overrides"."op" IN ('set', 'add', 'remove')),
	CONSTRAINT "catalog_overrides_on_source_change_check" CHECK ("catalog_overrides"."on_source_change" IN ('keep_ours', 'yield')),
	CONSTRAINT "catalog_overrides_state_check" CHECK ("catalog_overrides"."state" IN ('active', 'released', 'detached', 'archived')),
	CONSTRAINT "catalog_overrides_value_check" CHECK ("catalog_overrides"."op" <> 'set' OR ("catalog_overrides"."state" IN ('active', 'detached')) = ("catalog_overrides"."value" IS NOT NULL)),
	CONSTRAINT "catalog_overrides_media_item_id_media_items_id_fk" FOREIGN KEY ("media_item_id") REFERENCES "public"."media_items"("id") ON DELETE cascade ON UPDATE no action,
	CONSTRAINT "catalog_overrides_credit_user_id_users_id_fk" FOREIGN KEY ("credit_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "catalog_revisions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"override_id" uuid NOT NULL,
	"seq" integer NOT NULL,
	"entity_kind" text NOT NULL,
	"media_item_id" uuid,
	"season_number" integer,
	"episode_number" integer,
	"field" text NOT NULL,
	"item_key" text DEFAULT '' NOT NULL,
	"op" text NOT NULL,
	"value_before" jsonb,
	"before_origin" text NOT NULL,
	"value_after" jsonb,
	"source_value" jsonb,
	"origin" text NOT NULL,
	"fix_id" uuid,
	"author_id" uuid,
	"actor_id" uuid,
	"reason_code" text,
	"reason_note" text,
	"restores_before_seq" integer,
	"superseded_by_seq" integer,
	"reviewed_by" uuid,
	"reviewed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "catalog_revisions_target_check" CHECK ("catalog_revisions"."media_item_id" IS NOT NULL AND (("catalog_revisions"."entity_kind" = 'media' AND "catalog_revisions"."season_number" IS NULL AND "catalog_revisions"."episode_number" IS NULL) OR ("catalog_revisions"."entity_kind" = 'episode' AND "catalog_revisions"."season_number" IS NOT NULL AND "catalog_revisions"."episode_number" IS NOT NULL))),
	CONSTRAINT "catalog_revisions_op_check" CHECK ("catalog_revisions"."op" IN ('set', 'add', 'remove')),
	CONSTRAINT "catalog_revisions_before_origin_check" CHECK ("catalog_revisions"."before_origin" IN ('source', 'override')),
	CONSTRAINT "catalog_revisions_origin_check" CHECK ("catalog_revisions"."origin" IN ('fix', 'direct', 'revert', 'retract', 'source_takeover', 'relocate', 'detach', 'reattach')),
	CONSTRAINT "catalog_revisions_override_id_catalog_overrides_id_fk" FOREIGN KEY ("override_id") REFERENCES "public"."catalog_overrides"("id") ON DELETE cascade ON UPDATE no action,
	CONSTRAINT "catalog_revisions_media_item_id_media_items_id_fk" FOREIGN KEY ("media_item_id") REFERENCES "public"."media_items"("id") ON DELETE cascade ON UPDATE no action,
	CONSTRAINT "catalog_revisions_fix_id_catalog_fixes_id_fk" FOREIGN KEY ("fix_id") REFERENCES "public"."catalog_fixes"("id") ON DELETE set null ON UPDATE no action,
	CONSTRAINT "catalog_revisions_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action,
	CONSTRAINT "catalog_revisions_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action,
	CONSTRAINT "catalog_revisions_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "moderation_cases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"subject_id" uuid NOT NULL,
	"media_item_id" uuid,
	"opened_by" uuid,
	"priority" integer DEFAULT 0 NOT NULL,
	"status" text NOT NULL,
	"excluded_moderator_id" uuid,
	"claimed_by" uuid,
	"claimed_at" timestamp with time zone,
	"outcome" text,
	"closed_by" uuid,
	"opened_at" timestamp with time zone DEFAULT now() NOT NULL,
	"closed_at" timestamp with time zone,
	CONSTRAINT "moderation_cases_kind_check" CHECK ("moderation_cases"."kind" IN ('fix', 'report', 'appeal', 'source_change')),
	CONSTRAINT "moderation_cases_status_check" CHECK ("moderation_cases"."status" IN ('open', 'closed')),
	CONSTRAINT "moderation_cases_media_item_id_media_items_id_fk" FOREIGN KEY ("media_item_id") REFERENCES "public"."media_items"("id") ON DELETE cascade ON UPDATE no action,
	CONSTRAINT "moderation_cases_opened_by_users_id_fk" FOREIGN KEY ("opened_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action,
	CONSTRAINT "moderation_cases_excluded_moderator_id_users_id_fk" FOREIGN KEY ("excluded_moderator_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action,
	CONSTRAINT "moderation_cases_claimed_by_users_id_fk" FOREIGN KEY ("claimed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action,
	CONSTRAINT "moderation_cases_closed_by_users_id_fk" FOREIGN KEY ("closed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "moderation_appeals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"subject_kind" text NOT NULL,
	"subject_id" uuid NOT NULL,
	"decision_seq" integer NOT NULL,
	"author_id" uuid,
	"body" text NOT NULL,
	"evidence_url" text,
	"original_decider_id" uuid,
	"state" text NOT NULL,
	"decided_by" uuid,
	"decided_at" timestamp with time zone,
	"answer_code" text,
	"answer_note" text,
	"same_reviewer" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "moderation_appeals_subject_kind_check" CHECK ("moderation_appeals"."subject_kind" IN ('fix')),
	CONSTRAINT "moderation_appeals_state_check" CHECK ("moderation_appeals"."state" IN ('open', 'granted', 'denied', 'withdrawn')),
	CONSTRAINT "moderation_appeals_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action,
	CONSTRAINT "moderation_appeals_original_decider_id_users_id_fk" FOREIGN KEY ("original_decider_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action,
	CONSTRAINT "moderation_appeals_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "catalog_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client_key" uuid NOT NULL,
	"author_id" uuid,
	"media_item_id" uuid NOT NULL,
	"season_number" integer,
	"episode_number" integer,
	"body" text NOT NULL,
	"state" text NOT NULL,
	"topic" text,
	"resolution_note" text,
	"resolved_by" uuid,
	"resolved_at" timestamp with time zone,
	"notified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "catalog_reports_state_check" CHECK ("catalog_reports"."state" IN ('open', 'resolved', 'dismissed')),
	CONSTRAINT "catalog_reports_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action,
	CONSTRAINT "catalog_reports_media_item_id_media_items_id_fk" FOREIGN KEY ("media_item_id") REFERENCES "public"."media_items"("id") ON DELETE cascade ON UPDATE no action,
	CONSTRAINT "catalog_reports_resolved_by_users_id_fk" FOREIGN KEY ("resolved_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "moderation_roles" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"role" text NOT NULL,
	"granted_by" uuid,
	"granted_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "moderation_roles_role_check" CHECK ("moderation_roles"."role" IN ('moderator', 'editor')),
	CONSTRAINT "moderation_roles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action,
	CONSTRAINT "moderation_roles_granted_by_users_id_fk" FOREIGN KEY ("granted_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "catalog_fixes_client_key_uniq" ON "catalog_fixes" USING btree ("author_id","client_key","target_key","field","item_key");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "catalog_fixes_one_open_per_author_uniq" ON "catalog_fixes" USING btree ("author_id","target_key","field","item_key") WHERE "catalog_fixes"."state" IN ('draft', 'pending');--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "catalog_fixes_author_idx" ON "catalog_fixes" USING btree ("author_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "catalog_fixes_submission_idx" ON "catalog_fixes" USING btree ("submission_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "catalog_fixes_media_pending_idx" ON "catalog_fixes" USING btree ("media_item_id") WHERE "catalog_fixes"."state" = 'pending';--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "catalog_fixes_unnotified_idx" ON "catalog_fixes" USING btree ("decided_at") WHERE "catalog_fixes"."notified_seq" < "catalog_fixes"."decision_seq";--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "catalog_overrides_placed_uniq" ON "catalog_overrides" USING btree ("target_key","field","item_key") WHERE "catalog_overrides"."state" IN ('active', 'released');--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "catalog_overrides_media_idx" ON "catalog_overrides" USING btree ("media_item_id") WHERE "catalog_overrides"."state" IN ('active', 'released', 'detached');--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "catalog_overrides_attention_idx" ON "catalog_overrides" USING btree ("media_item_id") WHERE "catalog_overrides"."source_changed_at" IS NOT NULL OR "catalog_overrides"."state" = 'detached';--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "catalog_reports_client_key_uniq" ON "catalog_reports" USING btree ("author_id","client_key");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "catalog_reports_topic_idx" ON "catalog_reports" USING btree ("topic") WHERE "catalog_reports"."topic" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "catalog_revisions_override_seq_uniq" ON "catalog_revisions" USING btree ("override_id","seq");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "catalog_revisions_feed_idx" ON "catalog_revisions" USING btree ("created_at" DESC NULLS LAST,"id" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "catalog_revisions_author_idx" ON "catalog_revisions" USING btree ("author_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "catalog_revisions_fix_idx" ON "catalog_revisions" USING btree ("fix_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "moderation_appeals_once_uniq" ON "moderation_appeals" USING btree ("subject_kind","subject_id","decision_seq");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "moderation_cases_one_open_uniq" ON "moderation_cases" USING btree ("kind","subject_id") WHERE "moderation_cases"."status" = 'open';--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "moderation_cases_queue_idx" ON "moderation_cases" USING btree ("priority" DESC NULLS LAST,"opened_at") WHERE "moderation_cases"."status" = 'open';--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "notify_fixes" boolean DEFAULT true NOT NULL;--> statement-breakpoint
-- squawk-ignore ban-drop-constraint
ALTER TABLE "user_notifications" DROP CONSTRAINT IF EXISTS "user_notifications_subscription_required_check";--> statement-breakpoint
ALTER TABLE "user_notifications" ADD CONSTRAINT "user_notifications_subscription_required_check" CHECK ("user_notifications"."subscription_id" IS NOT NULL OR "user_notifications"."trigger"::text IN ('person_new_work', 'import_review', 'review_reply', 'review_reaction', 'moderation')) NOT VALID;--> statement-breakpoint
-- squawk-ignore ban-drop-constraint
ALTER TABLE "user_notifications" DROP CONSTRAINT IF EXISTS "user_notifications_media_required_check";--> statement-breakpoint
ALTER TABLE "user_notifications" ADD CONSTRAINT "user_notifications_media_required_check" CHECK ("user_notifications"."media_item_id" IS NOT NULL OR "user_notifications"."trigger"::text IN ('import_review', 'moderation')) NOT VALID;--> statement-breakpoint
-- squawk-ignore ban-drop-constraint
ALTER TABLE "user_subscriptions" DROP CONSTRAINT IF EXISTS "user_subscriptions_subscribable_trigger_check";--> statement-breakpoint
ALTER TABLE "user_subscriptions" ADD CONSTRAINT "user_subscriptions_subscribable_trigger_check" CHECK ("user_subscriptions"."trigger"::text NOT IN ('person_new_work', 'import_review', 'review_reply', 'review_reaction', 'moderation')) NOT VALID;--> statement-breakpoint
REVOKE ALL ON TABLE "catalog_fixes" FROM "ai_explorer";--> statement-breakpoint
GRANT SELECT ("id", "submission_id", "author_id", "entity_kind", "media_item_id", "season_number", "episode_number", "target_key", "anchor", "field", "item_key", "op", "base_value", "base_origin", "credit_opt_in", "flags", "state", "review_mode", "version", "decision_seq", "decided_by", "decided_at", "reason_code", "notified_seq", "submitted_at", "created_at", "updated_at") ON "catalog_fixes" TO "ai_explorer";--> statement-breakpoint
REVOKE ALL ON TABLE "catalog_revisions" FROM "ai_explorer";--> statement-breakpoint
GRANT SELECT ("id", "override_id", "seq", "entity_kind", "media_item_id", "season_number", "episode_number", "field", "item_key", "op", "value_before", "before_origin", "value_after", "source_value", "origin", "fix_id", "author_id", "actor_id", "reason_code", "restores_before_seq", "superseded_by_seq", "reviewed_by", "reviewed_at", "created_at") ON "catalog_revisions" TO "ai_explorer";--> statement-breakpoint
REVOKE ALL ON TABLE "moderation_appeals" FROM "ai_explorer";--> statement-breakpoint
GRANT SELECT ("id", "subject_kind", "subject_id", "decision_seq", "author_id", "original_decider_id", "state", "decided_by", "decided_at", "answer_code", "same_reviewer", "created_at") ON "moderation_appeals" TO "ai_explorer";--> statement-breakpoint
REVOKE ALL ON TABLE "catalog_reports" FROM "ai_explorer";--> statement-breakpoint
GRANT SELECT ("id", "author_id", "media_item_id", "season_number", "episode_number", "state", "topic", "resolved_by", "resolved_at", "notified_at", "created_at") ON "catalog_reports" TO "ai_explorer";--> statement-breakpoint
GRANT SELECT ("notify_fixes") ON "users" TO "ai_explorer";
