ALTER TABLE "import_pending_items" ADD COLUMN IF NOT EXISTS "reviewed_at" timestamp with time zone;
