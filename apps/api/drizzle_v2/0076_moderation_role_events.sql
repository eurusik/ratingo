CREATE TABLE IF NOT EXISTS "moderation_role_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"actor_id" uuid,
	"role" text NOT NULL,
	"action" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "moderation_role_events_role_check" CHECK ("moderation_role_events"."role" IN ('moderator', 'editor')),
	CONSTRAINT "moderation_role_events_action_check" CHECK ("moderation_role_events"."action" IN ('granted', 'revoked')),
	CONSTRAINT "moderation_role_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action,
	CONSTRAINT "moderation_role_events_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action
);
--> statement-breakpoint
ALTER TABLE "moderation_roles" ADD COLUMN IF NOT EXISTS "welcome_seen_at" timestamp with time zone;--> statement-breakpoint
INSERT INTO "moderation_role_events" ("user_id", "actor_id", "role", "action", "created_at")
SELECT "granted"."user_id", "granted"."granted_by", "granted"."role", 'granted', "granted"."granted_at"
FROM "moderation_roles" AS "granted"
WHERE NOT EXISTS (
	SELECT 1 FROM "moderation_role_events" AS "event" WHERE "event"."user_id" = "granted"."user_id"
);
