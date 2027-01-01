ALTER TABLE "user_media_state" ADD COLUMN IF NOT EXISTS "created_by_import" boolean DEFAULT false NOT NULL;--> statement-breakpoint
GRANT SELECT ("created_by_import") ON "user_media_state" TO "ai_explorer";--> statement-breakpoint
UPDATE "user_media_state" ums
SET "created_by_import" = true
WHERE ums."created_by_import" = false
	AND (
		(ums."user_id", ums."created_at") IN (
			SELECT "user_id", "created_at"
			FROM "user_media_state"
			GROUP BY "user_id", "created_at"
			HAVING count(*) > 1
		)
		OR EXISTS (
			SELECT 1
			FROM "import_pending_items" item
			JOIN "import_batches" batch ON batch."id" = item."batch_id"
			WHERE batch."user_id" = ums."user_id"
				AND item."media_item_id" = ums."media_item_id"
				AND item."status"::text = 'done'
				AND item."already_existed" IS NOT TRUE
				AND ums."created_at" AT TIME ZONE 'UTC' BETWEEN item."created_at" AND item."updated_at"
		)
	);--> statement-breakpoint
CREATE OR REPLACE VIEW "reporting"."internal_user_events" AS
SELECT ("created_at" AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Kyiv')::date AS "day", "user_id", 'watch_state'::text AS "kind"
FROM "user_media_state" WHERE "state_implied" = false AND "created_by_import" = false
UNION ALL
SELECT ("created_at" AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Kyiv')::date, "user_id", 'rating'
FROM "user_media_state" WHERE "rating" IS NOT NULL AND "created_by_import" = false
UNION ALL
SELECT ("created_at" AT TIME ZONE 'Europe/Kyiv')::date, "user_id", 'review'
FROM "reviews" WHERE "is_deleted" = false
UNION ALL
SELECT ("created_at" AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Kyiv')::date, "user_id", 'save'
FROM "user_media_actions" WHERE "action" IN ('save_for_later', 'consider') AND "context" IS DISTINCT FROM 'import'
UNION ALL
SELECT ("created_at" AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Kyiv')::date, "user_id", 'subscription'
FROM "user_media_actions" subscribed
WHERE "action" = 'subscribe'
	AND NOT EXISTS (
		SELECT 1
		FROM "user_media_actions" imported
		WHERE subscribed."context" = 'auto-plan'
			AND imported."user_id" = subscribed."user_id"
			AND imported."media_item_id" = subscribed."media_item_id"
			AND imported."action" = 'save_for_later'
			AND imported."context" = 'import'
			AND subscribed."created_at" BETWEEN imported."created_at" AND imported."created_at" + interval '1 minute'
	)
UNION ALL
SELECT "day", "user_id", 'import'
FROM (
	SELECT ("created_at" AT TIME ZONE 'Europe/Kyiv')::date AS "day", "user_id"
	FROM "import_batches"
	UNION
	SELECT ("created_at" AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Kyiv')::date, "user_id"
	FROM "user_media_state" WHERE "created_by_import"
) "import_days";
