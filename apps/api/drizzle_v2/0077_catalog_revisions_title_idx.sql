-- squawk-ignore require-concurrent-index-creation
CREATE INDEX IF NOT EXISTS "catalog_revisions_title_idx" ON "catalog_revisions" USING btree ("media_item_id","created_at","id");