ALTER TABLE "media_items" ADD COLUMN IF NOT EXISTS "english_title" text;--> statement-breakpoint
ALTER TABLE "media_items" ADD COLUMN IF NOT EXISTS "english_title_checked_at" timestamp;
