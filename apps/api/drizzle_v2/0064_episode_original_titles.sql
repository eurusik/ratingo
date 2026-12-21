ALTER TABLE "episodes" ADD COLUMN IF NOT EXISTS "original_title" text;--> statement-breakpoint
ALTER TABLE "shows" ADD COLUMN IF NOT EXISTS "episode_original_titles_checked_at" timestamp;
