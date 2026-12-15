UPDATE "media_items"
SET "slug" = regexp_replace(left("slug", 80), '-[^-]*$', '') || '-' || "tmdb_id",
    "updated_at" = now()
WHERE length("slug") > 100;
