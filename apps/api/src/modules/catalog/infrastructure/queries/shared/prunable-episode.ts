import { and, eq, isNotNull, notExists, type SQL } from 'drizzle-orm';

import * as schema from '@/database/schema';
import { type DrizzleTransaction } from '@/modules/catalog/infrastructure/utils/drizzle-transaction';

export function isPrunableEpisode(tx: DrizzleTransaction): SQL | undefined {
  return and(
    notExists(
      tx
        .select({ episodeId: schema.userEpisodeProgress.episodeId })
        .from(schema.userEpisodeProgress)
        .where(eq(schema.userEpisodeProgress.episodeId, schema.episodes.id)),
    ),
    notExists(
      tx
        .select({ episodeId: schema.userViewingEpisodes.episodeId })
        .from(schema.userViewingEpisodes)
        .where(
          and(
            eq(schema.userViewingEpisodes.episodeId, schema.episodes.id),
            isNotNull(schema.userViewingEpisodes.watchedAt),
          ),
        ),
    ),
  );
}
