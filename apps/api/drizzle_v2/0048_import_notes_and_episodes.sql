ALTER TABLE "import_pending_items" ADD COLUMN IF NOT EXISTS "year_source" text;--> statement-breakpoint
ALTER TABLE "import_pending_items" ADD COLUMN IF NOT EXISTS "notes" text;--> statement-breakpoint
ALTER TABLE "import_pending_items" ADD COLUMN IF NOT EXISTS "episodes" jsonb;