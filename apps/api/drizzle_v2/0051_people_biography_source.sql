ALTER TABLE "people" ADD COLUMN IF NOT EXISTS "biography_source" text;--> statement-breakpoint
ALTER TABLE "people" ADD COLUMN IF NOT EXISTS "biography_source_url" text;--> statement-breakpoint
UPDATE "people" SET "biography_source" = 'tmdb' WHERE "biography" IS NOT NULL AND "biography_source" IS NULL;
