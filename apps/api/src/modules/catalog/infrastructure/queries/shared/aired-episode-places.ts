import { and, eq } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { MediaType } from '@/common/enums/media-type.enum';
import { episodeAiredBy } from '@/database/episode-airing-conditions';
import * as schema from '@/database/schema';
import type { EpisodePlace } from '@/modules/shared/contracts';

export function listAiredEpisodePlaces(
  db: PostgresJsDatabase<typeof schema>,
  tmdbId: number,
  asOf: Date,
): Promise<EpisodePlace[]> {
  return db
    .select({ seasonNumber: schema.seasons.number, number: schema.episodes.number })
    .from(schema.episodes)
    .innerJoin(schema.seasons, eq(schema.seasons.id, schema.episodes.seasonId))
    .innerJoin(schema.shows, eq(schema.shows.id, schema.episodes.showId))
    .innerJoin(schema.mediaItems, eq(schema.mediaItems.id, schema.shows.mediaItemId))
    .where(
      and(
        eq(schema.mediaItems.type, MediaType.SHOW),
        eq(schema.mediaItems.tmdbId, tmdbId),
        episodeAiredBy(asOf),
      ),
    );
}
