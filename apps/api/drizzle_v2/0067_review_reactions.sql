DO $$ BEGIN
	CREATE TYPE "public"."review_reaction_type" AS ENUM('heart', 'laugh', 'wow', 'sad', 'fire', 'think');
EXCEPTION
	WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "review_reactions" (
	"review_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"reaction" "review_reaction_type" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "review_reactions_pk" PRIMARY KEY("review_id","user_id","reaction"),
	CONSTRAINT "review_reactions_review_id_reviews_id_fk" FOREIGN KEY ("review_id") REFERENCES "public"."reviews"("id") ON DELETE cascade ON UPDATE no action,
	CONSTRAINT "review_reactions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "review_reply_reactions" (
	"reply_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"reaction" "review_reaction_type" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "review_reply_reactions_pk" PRIMARY KEY("reply_id","user_id","reaction"),
	CONSTRAINT "review_reply_reactions_reply_id_review_replies_id_fk" FOREIGN KEY ("reply_id") REFERENCES "public"."review_replies"("id") ON DELETE cascade ON UPDATE no action,
	CONSTRAINT "review_reply_reactions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "review_reactions_reactors_idx" ON "review_reactions" USING btree ("review_id","reaction","created_at","user_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "review_reactions_user_idx" ON "review_reactions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "review_reply_reactions_reactors_idx" ON "review_reply_reactions" USING btree ("reply_id","reaction","created_at","user_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "review_reply_reactions_user_idx" ON "review_reply_reactions" USING btree ("user_id");--> statement-breakpoint
-- squawk-ignore changing-column-type, prefer-text-field, prefer-robust-stmts
ALTER TABLE "review_replies" ALTER COLUMN "content" SET DATA TYPE varchar(1000);--> statement-breakpoint
ALTER TABLE "review_replies" ADD COLUMN IF NOT EXISTS "has_spoiler" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "review_replies" ADD COLUMN IF NOT EXISTS "reactors_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "review_replies" ADD COLUMN IF NOT EXISTS "author_season" integer;--> statement-breakpoint
ALTER TABLE "review_replies" ADD COLUMN IF NOT EXISTS "author_episode" integer;--> statement-breakpoint
ALTER TABLE "review_replies" ADD COLUMN IF NOT EXISTS "author_finished" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "reviews" ADD COLUMN IF NOT EXISTS "reactors_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "reviews" ADD COLUMN IF NOT EXISTS "author_season" integer;--> statement-breakpoint
ALTER TABLE "reviews" ADD COLUMN IF NOT EXISTS "author_episode" integer;--> statement-breakpoint
ALTER TABLE "reviews" ADD COLUMN IF NOT EXISTS "author_finished" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE SCHEMA IF NOT EXISTS "ops_backup";--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ops_backup"."review_votes_20261213" AS SELECT * FROM "review_votes";--> statement-breakpoint
INSERT INTO "review_reactions" ("review_id", "user_id", "reaction", "created_at")
SELECT "review_id", "user_id", 'heart', "created_at"
FROM "review_votes"
WHERE "vote_type"::text = 'like'
ON CONFLICT DO NOTHING;--> statement-breakpoint
UPDATE "reviews" r
SET "reactors_count" = c."reactors"
FROM (
	SELECT "review_id", count(DISTINCT "user_id")::int AS "reactors"
	FROM "review_reactions"
	GROUP BY "review_id"
) c
WHERE c."review_id" = r."id" AND r."reactors_count" <> c."reactors";--> statement-breakpoint
DELETE FROM "review_votes" WHERE "vote_type"::text = 'dislike';
