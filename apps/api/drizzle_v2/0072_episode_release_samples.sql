CREATE TABLE IF NOT EXISTS "episode_release_samples" (
	"episode_id" uuid NOT NULL,
	"sampled_at" timestamp with time zone NOT NULL,
	"air_date" timestamp NOT NULL,
	"air_date_day_only" boolean,
	"watching_now" integer,
	"watchers" integer,
	"plays" integer,
	CONSTRAINT "episode_release_samples_episode_id_sampled_at_pk" PRIMARY KEY("episode_id","sampled_at"),
	CONSTRAINT "episode_release_samples_episode_id_episodes_id_fk" FOREIGN KEY ("episode_id") REFERENCES "public"."episodes"("id") ON DELETE cascade ON UPDATE no action
);
