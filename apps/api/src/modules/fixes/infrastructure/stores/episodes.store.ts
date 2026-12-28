import { eq, inArray } from 'drizzle-orm';

import * as schema from '@/database/schema';
import type { EpisodeAddress } from '@/modules/fixes/domain/entities/episode-address.entity';

import type { FixesTransaction } from './transaction';

export interface EpisodeRow {
  id: string;
  mediaItemId: string;
  address: EpisodeAddress;
  title: string | null;
  overview: string | null;
}

export async function readEpisodesByIds(
  tx: FixesTransaction,
  episodeIds: readonly string[],
): Promise<EpisodeRow[]> {
  const rows = await tx
    .select({
      id: schema.episodes.id,
      mediaItemId: schema.shows.mediaItemId,
      seasonNumber: schema.seasons.number,
      episodeNumber: schema.episodes.number,
      title: schema.episodes.title,
      overview: schema.episodes.overview,
    })
    .from(schema.episodes)
    .innerJoin(schema.seasons, eq(schema.seasons.id, schema.episodes.seasonId))
    .innerJoin(schema.shows, eq(schema.shows.id, schema.episodes.showId))
    .where(inArray(schema.episodes.id, [...episodeIds]));
  return rows.map(({ seasonNumber, episodeNumber, ...row }) => ({
    ...row,
    address: { seasonNumber, episodeNumber },
  }));
}
