ALTER TYPE "public"."subscription_trigger" ADD VALUE IF NOT EXISTS 'person_new_work';--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "people" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tmdb_id" integer NOT NULL,
	"imdb_id" text,
	"name" text NOT NULL,
	"also_known_as" text[],
	"profile_path" text,
	"known_for_department" text,
	"biography" text,
	"biography_language" text,
	"birthday" date,
	"deathday" date,
	"place_of_birth" text,
	"gender" integer,
	"popularity" double precision,
	"is_adult" boolean DEFAULT false NOT NULL,
	"external_ids" jsonb,
	"details_synced_at" timestamp,
	"credits_synced_at" timestamp,
	"baseline_at" timestamp,
	"tmdb_gone_at" timestamp,
	"sync_fail_count" integer DEFAULT 0 NOT NULL,
	"sync_retry_at" timestamp,
	"sync_version" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "people_tmdb_id_uniq" UNIQUE("tmdb_id")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "person_credits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"person_id" uuid NOT NULL,
	"media_type" "media_type" NOT NULL,
	"title_tmdb_id" integer NOT NULL,
	"credit_groups" text[] NOT NULL,
	"jobs" text[],
	"character" text,
	"title" text NOT NULL,
	"original_title" text,
	"poster_path" text,
	"release_date" date,
	"episode_count" integer,
	"billing_order" integer,
	"genre_ids" integer[],
	"vote_count" integer,
	"vote_average" double precision,
	"popularity" double precision,
	"known_for_rank" integer,
	"is_baseline" boolean DEFAULT false NOT NULL,
	"first_seen_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "person_credits_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "person_work_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"person_id" uuid NOT NULL,
	"media_type" "media_type" NOT NULL,
	"title_tmdb_id" integer NOT NULL,
	"kind" text NOT NULL,
	"dedupe_key" text DEFAULT '' NOT NULL,
	"credit_groups" text[],
	"jobs" text[],
	"character" text,
	"title" text,
	"poster_path" text,
	"release_date" date,
	"title_status" text,
	"occurred_at" timestamp NOT NULL,
	"notified_at" timestamp,
	CONSTRAINT "person_work_events_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "user_person_follows" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"person_id" uuid NOT NULL,
	"notify_groups" text[],
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "user_person_follows_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade,
	CONSTRAINT "user_person_follows_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE cascade
);
--> statement-breakpoint
-- squawk-ignore ban-drop-not-null, prefer-robust-stmts
ALTER TABLE "user_notifications" ALTER COLUMN "subscription_id" DROP NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "person_credits_person_title_uniq" ON "person_credits" USING btree ("person_id","media_type","title_tmdb_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "person_credits_person_release_idx" ON "person_credits" USING btree ("person_id","release_date","id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "person_credits_title_idx" ON "person_credits" USING btree ("media_type","title_tmdb_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "person_work_events_event_uniq" ON "person_work_events" USING btree ("person_id","media_type","title_tmdb_id","kind","dedupe_key");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "person_work_events_occurred_at_idx" ON "person_work_events" USING btree ("occurred_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "person_work_events_title_idx" ON "person_work_events" USING btree ("media_type","title_tmdb_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "user_person_follows_user_person_uniq" ON "user_person_follows" USING btree ("user_id","person_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "user_person_follows_person_idx" ON "user_person_follows" USING btree ("person_id");--> statement-breakpoint
DO $$ BEGIN
	IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'user_notifications_subscription_required_check') THEN
		ALTER TABLE "user_notifications" ADD CONSTRAINT "user_notifications_subscription_required_check" CHECK ("user_notifications"."subscription_id" IS NOT NULL OR "user_notifications"."trigger"::text = 'person_new_work') NOT VALID;
	END IF;
END $$;--> statement-breakpoint
DO $$ BEGIN
	IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'user_subscriptions_subscribable_trigger_check') THEN
		ALTER TABLE "user_subscriptions" ADD CONSTRAINT "user_subscriptions_subscribable_trigger_check" CHECK ("user_subscriptions"."trigger"::text <> 'person_new_work') NOT VALID;
	END IF;
END $$;