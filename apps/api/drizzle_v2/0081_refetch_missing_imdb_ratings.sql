UPDATE "media_items"
SET "rt_fetched_at" = NULL
WHERE "rating_imdb" IS NULL
	AND "imdb_id" IS NOT NULL
	AND "deleted_at" IS NULL
	AND "rt_fetched_at" IS NOT NULL
	AND ("vote_count_trakt" >= 20 OR "vote_count" >= 20);
