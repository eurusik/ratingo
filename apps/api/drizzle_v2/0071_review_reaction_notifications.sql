ALTER TYPE "public"."subscription_trigger" ADD VALUE IF NOT EXISTS 'review_reaction';--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "notify_reactions" boolean DEFAULT true NOT NULL;--> statement-breakpoint
-- squawk-ignore ban-drop-constraint
ALTER TABLE "user_notifications" DROP CONSTRAINT IF EXISTS "user_notifications_subscription_required_check";--> statement-breakpoint
ALTER TABLE "user_notifications" ADD CONSTRAINT "user_notifications_subscription_required_check" CHECK ("user_notifications"."subscription_id" IS NOT NULL OR "user_notifications"."trigger"::text IN ('person_new_work', 'import_review', 'review_reply', 'review_reaction')) NOT VALID;--> statement-breakpoint
-- squawk-ignore ban-drop-constraint
ALTER TABLE "user_subscriptions" DROP CONSTRAINT IF EXISTS "user_subscriptions_subscribable_trigger_check";--> statement-breakpoint
ALTER TABLE "user_subscriptions" ADD CONSTRAINT "user_subscriptions_subscribable_trigger_check" CHECK ("user_subscriptions"."trigger"::text NOT IN ('person_new_work', 'import_review', 'review_reply', 'review_reaction')) NOT VALID;--> statement-breakpoint
GRANT SELECT ("notify_reactions") ON "users" TO "ai_explorer";
