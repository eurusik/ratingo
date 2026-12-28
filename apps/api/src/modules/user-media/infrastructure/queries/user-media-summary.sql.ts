import { sql } from 'drizzle-orm';

import { MediaType } from '@/common/enums/media-type.enum';
import * as schema from '@/database/schema';
import { type ContinuePointRow } from '@/modules/user-media/infrastructure/mappers/continue-point.mapper';

import { activeRewatchIdSql, regularEpisodesOf } from './rewatch.sql';

export const mediaSummaryColumns = {
  id: schema.mediaItems.id,
  type: schema.mediaItems.type,
  title: schema.mediaItems.title,
  slug: schema.mediaItems.slug,
  posterPath: schema.mediaItems.posterPath,
  releaseDate: schema.mediaItems.releaseDate,
  qualityScore: schema.mediaStats.qualityScore,
};

const REGULAR_EPISODES_OF_TITLE = regularEpisodesOf(schema.mediaItems.id);

export function progressTotalSql(userId: string) {
  return sql<number | null>`
              CASE WHEN ${schema.mediaItems.type} = ${MediaType.SHOW} THEN COALESCE(
                (
                  SELECT NULLIF(COUNT(*), 0)::int FROM ${schema.userViewingEpisodes} repeated
                  WHERE repeated.viewing_id = ${activeRewatchIdSql(userId, schema.mediaItems.id)}
                ),
                (SELECT COUNT(*)::int FROM ${REGULAR_EPISODES_OF_TITLE})
              ) ELSE NULL END
            `.as('progress_total');
}

export function progressWatchedSql(userId: string) {
  return sql<number | null>`
              CASE WHEN ${schema.mediaItems.type} = ${MediaType.SHOW} THEN COALESCE(
                (
                  SELECT COUNT(repeated.watched_at)::int FROM ${schema.userViewingEpisodes} repeated
                  WHERE repeated.viewing_id = ${activeRewatchIdSql(userId, schema.mediaItems.id)}
                  HAVING COUNT(*) > 0
                ),
                (
                  SELECT COUNT(*)::int FROM ${REGULAR_EPISODES_OF_TITLE}
                  JOIN ${schema.userEpisodeProgress} uep
                    ON uep.episode_id = e.id AND uep.user_id = ${userId}
                )
              ) ELSE NULL END
            `.as('progress_watched');
}

export function noContinuePointSql() {
  return sql<ContinuePointRow | null>`NULL`.as('continue_point');
}

export function continuePointSql(userId: string) {
  return sql<ContinuePointRow | null>`
              CASE WHEN ${schema.mediaItems.type} = ${MediaType.SHOW} THEN (
                WITH rewatch AS (
                  SELECT ${activeRewatchIdSql(userId, schema.mediaItems.id)} AS id
                ),
                pass AS (
                  SELECT s.number AS sn, e.number AS en, e.id, e.air_date, e.air_date_day_only,
                    CASE WHEN rewatch.id IS NULL THEN uep.watched_at ELSE repeated.watched_at END
                      AS watched_at
                  FROM ${REGULAR_EPISODES_OF_TITLE}
                  CROSS JOIN rewatch
                  LEFT JOIN ${schema.userEpisodeProgress} uep
                    ON uep.user_id = ${userId} AND uep.episode_id = e.id
                  LEFT JOIN ${schema.userViewingEpisodes} repeated
                    ON repeated.viewing_id = rewatch.id AND repeated.episode_id = e.id
                  WHERE rewatch.id IS NULL OR repeated.episode_id IS NOT NULL
                ),
                last_watched AS (
                  SELECT max(ARRAY[sn, en]) AS position FROM pass WHERE watched_at IS NOT NULL
                ),
                next_episode AS (
                  SELECT sn AS season, en AS episode, id AS episode_id, to_char(air_date, 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS air_date, air_date_day_only
                  FROM pass
                  CROSS JOIN last_watched
                  WHERE pass.watched_at IS NULL
                  AND (last_watched.position IS NULL OR ARRAY[sn, en] > last_watched.position)
                  ORDER BY sn, en
                  LIMIT 1
                )
                SELECT json_build_object('season', season, 'episode', episode, 'episodeId', episode_id, 'airDate', air_date, 'airDateDayOnly', air_date_day_only) FROM next_episode
              ) ELSE NULL END
            `.as('continue_point');
}
