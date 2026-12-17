SET LOCAL lock_timeout = '10s';--> statement-breakpoint
-- squawk-ignore require-concurrent-index-deletion
DROP INDEX IF EXISTS "episodes_season_idx";--> statement-breakpoint
-- squawk-ignore require-concurrent-index-deletion
DROP INDEX IF EXISTS "episodes_show_idx";--> statement-breakpoint
-- squawk-ignore require-concurrent-index-deletion
DROP INDEX IF EXISTS "episodes_show_air_date_idx";--> statement-breakpoint
-- squawk-ignore require-concurrent-index-deletion
DROP INDEX IF EXISTS "movies_media_item_idx";--> statement-breakpoint
-- squawk-ignore require-concurrent-index-deletion
DROP INDEX IF EXISTS "seasons_show_idx";--> statement-breakpoint
-- squawk-ignore require-concurrent-index-deletion
DROP INDEX IF EXISTS "shows_media_item_idx";--> statement-breakpoint
-- squawk-ignore require-concurrent-index-deletion
DROP INDEX IF EXISTS "media_watch_offers_media_idx";--> statement-breakpoint
-- squawk-ignore require-concurrent-index-deletion
DROP INDEX IF EXISTS "media_watch_offers_provider_idx";--> statement-breakpoint
-- squawk-ignore require-concurrent-index-deletion
DROP INDEX IF EXISTS "media_catalog_eval_status_idx";--> statement-breakpoint
-- squawk-ignore require-concurrent-index-deletion
DROP INDEX IF EXISTS "media_catalog_eval_context_idx";--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_index i
    JOIN pg_class c ON c.oid = i.indexrelid
    JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = i.indkey[0]
    WHERE c.relname = 'media_catalog_eval_policy_status_relevance_idx'
      AND i.indisvalid
      AND i.indpred IS NULL
      AND a.attname = 'policy_version'
  ) THEN
    DROP INDEX IF EXISTS "media_catalog_eval_policy_version_idx";
  END IF;
  IF EXISTS (
    SELECT 1
    FROM pg_index i
    JOIN pg_class c ON c.oid = i.indexrelid
    JOIN pg_attribute first_column ON first_column.attrelid = i.indrelid AND first_column.attnum = i.indkey[0]
    JOIN pg_attribute second_column ON second_column.attrelid = i.indrelid AND second_column.attnum = i.indkey[1]
    WHERE c.relname = 'idx_media_catalog_evaluations_version_item_status'
      AND i.indisvalid
      AND i.indpred IS NULL
      AND first_column.attname = 'policy_version'
      AND second_column.attname = 'media_item_id'
  ) THEN
    DROP INDEX IF EXISTS "idx_media_catalog_evaluations_version_item";
  END IF;
END $$;
