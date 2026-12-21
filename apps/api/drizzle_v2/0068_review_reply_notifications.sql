ALTER TYPE "public"."subscription_trigger" ADD VALUE IF NOT EXISTS 'review_reply';--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "review_thread_mutes" (
	"user_id" uuid NOT NULL,
	"review_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "review_thread_mutes_pk" PRIMARY KEY("user_id","review_id"),
	CONSTRAINT "review_thread_mutes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action,
	CONSTRAINT "review_thread_mutes_review_id_reviews_id_fk" FOREIGN KEY ("review_id") REFERENCES "public"."reviews"("id") ON DELETE cascade ON UPDATE no action
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "review_thread_mutes_review_idx" ON "review_thread_mutes" USING btree ("review_id");--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "notify_discussions" boolean DEFAULT true NOT NULL;--> statement-breakpoint
-- squawk-ignore ban-drop-constraint
ALTER TABLE "user_notifications" DROP CONSTRAINT IF EXISTS "user_notifications_subscription_required_check";--> statement-breakpoint
ALTER TABLE "user_notifications" ADD CONSTRAINT "user_notifications_subscription_required_check" CHECK ("user_notifications"."subscription_id" IS NOT NULL OR "user_notifications"."trigger"::text IN ('person_new_work', 'import_review', 'review_reply')) NOT VALID;--> statement-breakpoint
-- squawk-ignore ban-drop-constraint
ALTER TABLE "user_subscriptions" DROP CONSTRAINT IF EXISTS "user_subscriptions_subscribable_trigger_check";--> statement-breakpoint
ALTER TABLE "user_subscriptions" ADD CONSTRAINT "user_subscriptions_subscribable_trigger_check" CHECK ("user_subscriptions"."trigger"::text NOT IN ('person_new_work', 'import_review', 'review_reply')) NOT VALID;--> statement-breakpoint
GRANT SELECT ("notify_discussions") ON "users" TO "ai_explorer";
