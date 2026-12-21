ALTER TYPE "public"."subscription_trigger" ADD VALUE IF NOT EXISTS 'import_review';--> statement-breakpoint
-- squawk-ignore ban-drop-not-null, prefer-robust-stmts
ALTER TABLE "user_notifications" ALTER COLUMN "media_item_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "import_batches" ADD COLUMN IF NOT EXISTS "review_notified_at" timestamp with time zone;--> statement-breakpoint
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX IF NOT EXISTS "import_batches_unsettled_idx" ON "import_batches" USING btree ("user_id") WHERE "import_batches"."review_notified_at" IS NULL AND "import_batches"."status" = 'completed';--> statement-breakpoint
-- squawk-ignore ban-drop-constraint
ALTER TABLE "user_notifications" DROP CONSTRAINT IF EXISTS "user_notifications_subscription_required_check";--> statement-breakpoint
ALTER TABLE "user_notifications" ADD CONSTRAINT "user_notifications_subscription_required_check" CHECK ("user_notifications"."subscription_id" IS NOT NULL OR "user_notifications"."trigger"::text IN ('person_new_work', 'import_review')) NOT VALID;--> statement-breakpoint
-- squawk-ignore ban-drop-constraint
ALTER TABLE "user_subscriptions" DROP CONSTRAINT IF EXISTS "user_subscriptions_subscribable_trigger_check";--> statement-breakpoint
ALTER TABLE "user_subscriptions" ADD CONSTRAINT "user_subscriptions_subscribable_trigger_check" CHECK ("user_subscriptions"."trigger"::text NOT IN ('person_new_work', 'import_review')) NOT VALID;--> statement-breakpoint
DO $$ BEGIN
	IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'user_notifications_media_required_check') THEN
		ALTER TABLE "user_notifications" ADD CONSTRAINT "user_notifications_media_required_check" CHECK ("user_notifications"."media_item_id" IS NOT NULL OR "user_notifications"."trigger"::text = 'import_review') NOT VALID;
	END IF;
END $$;
