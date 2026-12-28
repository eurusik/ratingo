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
