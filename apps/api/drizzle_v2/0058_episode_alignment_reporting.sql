CREATE OR REPLACE VIEW "reporting"."episode_alignment_coverage" AS
SELECT
  m."title",
  m."tmdb_id",
  a."aired",
  a."paired",
  a."aligned_at",
  (SELECT count(*)::integer FROM "user_media_state" s WHERE s."media_item_id" = m."id") AS "followers"
FROM "show_episode_alignments" a
JOIN "shows" sh ON sh."id" = a."show_id"
JOIN "media_items" m ON m."id" = sh."media_item_id"
WHERE m."deleted_at" IS NULL;--> statement-breakpoint
GRANT SELECT ON "reporting"."episode_alignment_coverage" TO "ai_reader";
