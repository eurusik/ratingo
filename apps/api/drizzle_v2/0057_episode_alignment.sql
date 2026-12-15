CREATE TABLE IF NOT EXISTS "episode_tmdb_pairs" (
	"episode_id" uuid NOT NULL CONSTRAINT "episode_tmdb_pairs_episode_id_episodes_id_fk" REFERENCES "public"."episodes"("id") ON DELETE cascade,
	"show_id" uuid NOT NULL CONSTRAINT "episode_tmdb_pairs_show_id_shows_id_fk" REFERENCES "public"."shows"("id") ON DELETE cascade,
	"tmdb_episode_id" integer NOT NULL,
	"tmdb_season" integer NOT NULL,
	"tmdb_number" integer NOT NULL,
	"part" integer DEFAULT 0 NOT NULL,
	"method" text NOT NULL,
	"confidence" real NOT NULL,
	CONSTRAINT "episode_tmdb_pairs_episode_id_tmdb_episode_id_pk" PRIMARY KEY("episode_id","tmdb_episode_id"),
	CONSTRAINT "episode_tmdb_pairs_method_check" CHECK ("method" IN ('date_title', 'date', 'title', 'order', 'segments', 'two_part')),
	CONSTRAINT "episode_tmdb_pairs_confidence_check" CHECK ("confidence" >= 0 AND "confidence" <= 1)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "show_episode_alignments" (
	"show_id" uuid PRIMARY KEY NOT NULL CONSTRAINT "show_episode_alignments_show_id_shows_id_fk" REFERENCES "public"."shows"("id") ON DELETE cascade,
	"ours_fingerprint" text NOT NULL,
	"tmdb_fingerprints" jsonb NOT NULL,
	"algorithm_version" integer NOT NULL,
	"aired" integer NOT NULL,
	"paired" integer NOT NULL,
	"aligned_at" timestamp with time zone NOT NULL,
	CONSTRAINT "show_episode_alignments_counts_check" CHECK ("paired" >= 0 AND "paired" <= "aired")
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "episode_tmdb_pairs_show_idx" ON "episode_tmdb_pairs" USING btree ("show_id");
