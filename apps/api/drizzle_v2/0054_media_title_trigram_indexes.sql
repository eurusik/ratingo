-- squawk-ignore require-concurrent-index-creation
CREATE INDEX IF NOT EXISTS "media_title_trgm_idx" ON "media_items" USING gin ("title" gin_trgm_ops);--> statement-breakpoint
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX IF NOT EXISTS "media_original_title_trgm_idx" ON "media_items" USING gin ("original_title" gin_trgm_ops);
