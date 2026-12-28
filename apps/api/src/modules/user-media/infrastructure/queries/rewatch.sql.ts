import { sql, type SQL, type SQLWrapper } from 'drizzle-orm';

import { MediaType } from '@/common/enums/media-type.enum';
import { episodeAiredBy, episodeAiredByStoredTime } from '@/database/episode-airing-conditions';
import * as schema from '@/database/schema';
import { SPECIALS_SEASON_NUMBER } from '@/modules/user-media/domain/constants/episode-progress.constants';
import { type ActiveRewatch } from '@/modules/user-media/domain/entities/rewatch.entity';

export interface ViewedEpisodes {
  viewingId: string;
  mediaItemId: string;
  airedBy: Date;
  watchedAt: Date | null;
}

export function activeRewatchIdSql(
  userId: SQLWrapper | string,
  mediaItemId: SQLWrapper | string,
): SQL {
  return sql`(
    SELECT active.id FROM ${schema.userViewings} active
    WHERE active.user_id = ${userId}
      AND active.media_item_id = ${mediaItemId}
      AND active.status = 'active'
  )`;
}

export function rewatchNumberSql(
  userId: SQLWrapper | string,
  mediaItemId: SQLWrapper | string,
): SQL<number> {
  return sql<number>`(
    SELECT count(*)::int + 1 FROM ${schema.userViewings} finished
    WHERE finished.user_id = ${userId}
      AND finished.media_item_id = ${mediaItemId}
      AND finished.status = 'finished'
  )`;
}

export function activeRewatchSql(userId: string) {
  const rewatchId = activeRewatchIdSql(userId, schema.mediaItems.id);
  return sql<ActiveRewatch | null>`(
    SELECT json_build_object('viewingId', rewatch.id, 'number', rewatch.number)
    FROM (SELECT ${rewatchId} AS id, ${rewatchNumberSql(userId, schema.mediaItems.id)} AS number) rewatch
    WHERE rewatch.id IS NOT NULL
  )`.as('rewatch');
}

export function isRewatchedShowSql(): SQL {
  return sql`(
    ${schema.mediaItems.type} = ${MediaType.SHOW}
    AND EXISTS (
      SELECT 1 FROM ${schema.userViewings} repeat
      WHERE repeat.user_id = ${schema.userMediaState.userId}
        AND repeat.media_item_id = ${schema.userMediaState.mediaItemId}
        AND repeat.is_rewatch
        AND repeat.status <> 'stopped'
    )
  )`;
}

export function regularEpisodesOf(mediaItemId: SQLWrapper | string): SQL {
  return sql`
    ${schema.episodes} e
    JOIN ${schema.seasons} s ON s.id = e.season_id AND s.number > ${SPECIALS_SEASON_NUMBER}
    JOIN ${schema.shows} sh ON sh.id = s.show_id AND sh.media_item_id = ${mediaItemId}
  `;
}

const EPISODE_ROW_AIR_DATE = {
  airDate: sql`e.air_date`,
  airDateDayOnly: sql`e.air_date_day_only`,
};

export function episodeRowAiredBy(asOf: Date): SQL {
  return episodeAiredBy(asOf, EPISODE_ROW_AIR_DATE);
}

export function episodeRowAiredByStoredTime(asOf: SQLWrapper): SQL {
  return episodeAiredByStoredTime(asOf, EPISODE_ROW_AIR_DATE);
}

export function listViewedEpisodesSql({
  viewingId,
  mediaItemId,
  airedBy,
  watchedAt,
}: ViewedEpisodes): SQL {
  return sql`
    INSERT INTO ${schema.userViewingEpisodes} (viewing_id, episode_id, watched_at)
    SELECT ${viewingId}::uuid, e.id, ${watchedAt?.toISOString() ?? null}::timestamptz
    FROM ${regularEpisodesOf(mediaItemId)}
    WHERE ${episodeRowAiredBy(airedBy)}
    RETURNING episode_id
  `;
}

export function stopActiveRewatchSql(userId: string, mediaItemId: string): SQL {
  return sql`
    UPDATE ${schema.userViewings} SET status = 'stopped'
    WHERE user_id = ${userId} AND media_item_id = ${mediaItemId} AND status = 'active'
  `;
}
