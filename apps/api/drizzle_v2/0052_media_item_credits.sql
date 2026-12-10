CREATE TABLE IF NOT EXISTS "media_item_credits" (
	"media_item_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"position" integer NOT NULL,
	"person_tmdb_id" integer NOT NULL,
	"name" text NOT NULL,
	"original_name" text,
	"profile_path" text,
	"characters" text[],
	"billing_order" integer,
	"episode_count" integer,
	"department" text,
	"job" text,
	CONSTRAINT "media_item_credits_pk" PRIMARY KEY("media_item_id","kind","position"),
	CONSTRAINT "media_item_credits_kind_check" CHECK ("kind" IN ('cast', 'crew')),
	CONSTRAINT "media_item_credits_media_item_id_media_items_id_fk" FOREIGN KEY ("media_item_id") REFERENCES "public"."media_items"("id") ON DELETE cascade ON UPDATE no action
);
--> statement-breakpoint
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX IF NOT EXISTS "people_credits_synced_at_idx" ON "people" USING btree ("credits_synced_at") WHERE "people"."credits_synced_at" IS NOT NULL;
