ALTER TABLE "import_batches" ADD COLUMN IF NOT EXISTS "existing_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "import_batches" ADD COLUMN IF NOT EXISTS "overwrite_existing" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "import_pending_items" ADD COLUMN IF NOT EXISTS "search_title" text;--> statement-breakpoint
ALTER TABLE "import_pending_items" ADD COLUMN IF NOT EXISTS "year" integer;--> statement-breakpoint
ALTER TABLE "import_pending_items" ADD COLUMN IF NOT EXISTS "type_hint" text;--> statement-breakpoint
ALTER TABLE "import_pending_items" ADD COLUMN IF NOT EXISTS "already_existed" boolean;