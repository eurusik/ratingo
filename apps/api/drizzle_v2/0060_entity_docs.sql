CREATE TABLE IF NOT EXISTS "entity_docs" (
	"kind" text NOT NULL,
	"tmdb_id" integer NOT NULL,
	"schema_version" integer NOT NULL,
	"body" bytea NOT NULL,
	"fetched_at" timestamp NOT NULL,
	"last_seen_at" timestamp,
	CONSTRAINT "entity_docs_pkey" PRIMARY KEY("kind","tmdb_id")
);
--> statement-breakpoint
-- squawk-ignore require-concurrent-index-creation
CREATE INDEX IF NOT EXISTS "entity_docs_last_seen_at_idx" ON "entity_docs" USING btree ("last_seen_at");
