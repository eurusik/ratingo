DO $$ BEGIN
	CREATE TYPE "public"."viewing_status" AS ENUM('active', 'finished', 'stopped');
EXCEPTION
	WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "user_viewings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"media_item_id" uuid NOT NULL,
	"is_rewatch" boolean DEFAULT false NOT NULL,
	"status" "viewing_status" DEFAULT 'finished' NOT NULL,
	"watched_at" timestamp with time zone,
	"date_known" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_viewings_library_entry_fk" FOREIGN KEY ("user_id","media_item_id") REFERENCES "public"."user_media_state"("user_id","media_item_id") ON DELETE cascade ON UPDATE no action,
	CONSTRAINT "user_viewings_finished_has_date_check" CHECK (("user_viewings"."status" = 'finished') = ("user_viewings"."watched_at" IS NOT NULL)),
	CONSTRAINT "user_viewings_first_is_finished_check" CHECK ("user_viewings"."is_rewatch" OR "user_viewings"."status" = 'finished')
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "user_viewing_episodes" (
	"viewing_id" uuid NOT NULL,
	"episode_id" uuid NOT NULL,
	"watched_at" timestamp with time zone,
	CONSTRAINT "user_viewing_episodes_viewing_id_episode_id_pk" PRIMARY KEY("viewing_id","episode_id"),
	CONSTRAINT "user_viewing_episodes_viewing_id_user_viewings_id_fk" FOREIGN KEY ("viewing_id") REFERENCES "public"."user_viewings"("id") ON DELETE cascade ON UPDATE no action,
	CONSTRAINT "user_viewing_episodes_episode_id_episodes_id_fk" FOREIGN KEY ("episode_id") REFERENCES "public"."episodes"("id") ON DELETE cascade ON UPDATE no action
);
--> statement-breakpoint
ALTER TABLE "user_episode_progress" ADD COLUMN IF NOT EXISTS "date_known" boolean DEFAULT true NOT NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "user_viewing_episodes_episode_idx" ON "user_viewing_episodes" USING btree ("episode_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "user_viewings_user_media_idx" ON "user_viewings" USING btree ("user_id","media_item_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "user_viewings_one_first_uniq" ON "user_viewings" USING btree ("user_id","media_item_id") WHERE NOT "user_viewings"."is_rewatch";--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "user_viewings_one_active_uniq" ON "user_viewings" USING btree ("user_id","media_item_id") WHERE "user_viewings"."status" = 'active';--> statement-breakpoint
INSERT INTO "user_viewings" ("user_id", "media_item_id", "watched_at", "date_known")
SELECT
	ums."user_id",
	ums."media_item_id",
	COALESCE(last_episode."watched_at", ums."created_at" AT TIME ZONE 'UTC'),
	COALESCE(last_episode."date_known", false)
FROM "user_media_state" ums
JOIN "media_items" mi ON mi."id" = ums."media_item_id"
LEFT JOIN LATERAL (
	SELECT uep."watched_at", uep."date_known"
	FROM "shows" sh
	JOIN "seasons" s ON s."show_id" = sh."id" AND s."number" <> 0
	JOIN "episodes" e ON e."season_id" = s."id"
	JOIN "user_episode_progress" uep ON uep."episode_id" = e."id" AND uep."user_id" = ums."user_id"
	WHERE sh."media_item_id" = ums."media_item_id"
	ORDER BY uep."watched_at" DESC
	LIMIT 1
) last_episode ON true
WHERE (mi."type" = 'movie' AND (ums."state" = 'completed' OR ums."rating" IS NOT NULL))
	OR (mi."type" = 'show' AND ums."state"::text IN ('completed', 'caught_up'))
ON CONFLICT ("user_id", "media_item_id") WHERE NOT "is_rewatch" DO NOTHING;
