ALTER TABLE "media_items" ADD COLUMN IF NOT EXISTS "release_date_year_only" boolean;--> statement-breakpoint
ALTER TABLE "media_items" ADD COLUMN IF NOT EXISTS "tagline" text;--> statement-breakpoint
ALTER TABLE "media_items" ADD COLUMN IF NOT EXISTS "age_rating" text;--> statement-breakpoint
ALTER TABLE "media_items" ADD COLUMN IF NOT EXISTS "us_certification" text;--> statement-breakpoint
ALTER TABLE "media_items" ADD COLUMN IF NOT EXISTS "mobile_backdrop_path" text;--> statement-breakpoint
ALTER TABLE "media_items" ADD COLUMN IF NOT EXISTS "hidden_stills" text[];--> statement-breakpoint
ALTER TABLE "media_items" ADD COLUMN IF NOT EXISTS "stills_checked_at" timestamp;