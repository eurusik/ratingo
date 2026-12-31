CREATE TABLE IF NOT EXISTS "catalog_images" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"media_item_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"origin" text NOT NULL,
	"path" text NOT NULL,
	"language" text,
	"width" integer NOT NULL,
	"height" integer NOT NULL,
	"content_hash" text,
	"added_by" uuid,
	"ready_at" timestamp with time zone,
	"published_at" timestamp with time zone,
	"touched_at" timestamp with time zone DEFAULT now() NOT NULL,
	"removing_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "catalog_images_kind_check" CHECK ("catalog_images"."kind" IN ('poster', 'backdrop')),
	CONSTRAINT "catalog_images_origin_check" CHECK ("catalog_images"."origin" IN ('tmdb', 'upload')),
	CONSTRAINT "catalog_images_upload_check" CHECK (("catalog_images"."origin" = 'upload') = ("catalog_images"."content_hash" IS NOT NULL)),
	CONSTRAINT "catalog_images_media_item_id_media_items_id_fk" FOREIGN KEY ("media_item_id") REFERENCES "public"."media_items"("id") ON DELETE cascade ON UPDATE no action,
	CONSTRAINT "catalog_images_added_by_users_id_fk" FOREIGN KEY ("added_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "catalog_images_path_uniq" ON "catalog_images" USING btree ("media_item_id","kind","path");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "catalog_images_hash_uniq" ON "catalog_images" USING btree ("media_item_id","kind","content_hash") WHERE "catalog_images"."content_hash" IS NOT NULL AND "catalog_images"."removing_at" IS NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "catalog_images_unused_idx" ON "catalog_images" USING btree ("touched_at") WHERE "catalog_images"."published_at" IS NULL;
