import { inArray, isNotNull, sql, type SQL } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { MediaType } from '@/common/enums/media-type.enum';
import * as schema from '@/database/schema';
import { SPECIALS_SEASON_NUMBER } from '@/modules/user-media/domain/constants/episode-progress.constants';
import {
  FINISHED_SHOW_STATES,
  USER_MEDIA_STATE,
} from '@/modules/user-media/domain/entities/user-media-state.entity';

const IMPORTED_DAY_PRECISION = '1 day';

type SqlExecutor = Pick<PostgresJsDatabase<typeof schema>, 'execute'>;

export interface WatchedTitle {
  mediaItemId: string;
  watchedAt: Date | null;
}

const isWatchedMovie = sql`(
  ${schema.mediaItems.type} = ${MediaType.MOVIE}
  AND (${schema.userMediaState.state} = ${USER_MEDIA_STATE.COMPLETED} OR ${isNotNull(schema.userMediaState.rating)})
)`;

const isFinishedShow = sql`(
  ${schema.mediaItems.type} = ${MediaType.SHOW}
  AND ${inArray(schema.userMediaState.state, [...FINISHED_SHOW_STATES])}
)`;

const lastWatchedEpisode = sql`
  SELECT uep.watched_at, uep.date_known
  FROM ${schema.shows} sh
  JOIN ${schema.seasons} s ON s.show_id = sh.id AND s.number <> ${SPECIALS_SEASON_NUMBER}
  JOIN ${schema.episodes} e ON e.season_id = s.id
  JOIN ${schema.userEpisodeProgress} uep
    ON uep.episode_id = e.id AND uep.user_id = ${schema.userMediaState.userId}
  WHERE sh.media_item_id = ${schema.userMediaState.mediaItemId}
  ORDER BY uep.watched_at DESC
  LIMIT 1
`;

export async function recordFirstViewings(
  db: SqlExecutor,
  userId: string,
  titles: readonly WatchedTitle[],
  { isMarkedNow }: { isMarkedNow: boolean },
): Promise<void> {
  if (titles.length === 0) return;
  const rows = sql.join(
    titles.map(
      ({ mediaItemId, watchedAt }) =>
        sql`(${mediaItemId}::uuid, ${watchedAt?.toISOString() ?? null}::timestamptz)`,
    ),
    sql`, `,
  );
  await db.execute(sql`
    INSERT INTO ${schema.userViewings} (user_id, media_item_id, watched_at, date_known)
    SELECT
      ${schema.userMediaState.userId},
      ${schema.userMediaState.mediaItemId},
      COALESCE(title.watched_at, last_episode.watched_at, now()),
      title.watched_at IS NOT NULL OR COALESCE(last_episode.date_known, ${isMarkedNow}::boolean)
    FROM (VALUES ${rows}) AS title (media_item_id, watched_at)
    JOIN ${schema.userMediaState}
      ON ${schema.userMediaState.mediaItemId} = title.media_item_id
      AND ${schema.userMediaState.userId} = ${userId}
    JOIN ${schema.mediaItems} ON ${schema.mediaItems.id} = title.media_item_id
    LEFT JOIN LATERAL (${lastWatchedEpisode}) last_episode ON true
    WHERE ${isWatchedMovie} OR ${isFinishedShow}
    ON CONFLICT (user_id, media_item_id) WHERE NOT is_rewatch DO NOTHING
  `);
}

export async function withdrawUnwatchedMovieViewings(
  db: SqlExecutor,
  userId: string,
  mediaItemId: string,
): Promise<void> {
  await db.execute(sql`
    DELETE FROM ${schema.userViewings} viewing
    USING ${schema.userMediaState}, ${schema.mediaItems}
    WHERE viewing.user_id = ${userId}
      AND viewing.media_item_id = ${mediaItemId}
      AND ${schema.userMediaState.userId} = viewing.user_id
      AND ${schema.userMediaState.mediaItemId} = viewing.media_item_id
      AND ${schema.mediaItems.id} = viewing.media_item_id
      AND ${schema.mediaItems.type} = ${MediaType.MOVIE}
      AND NOT ${isWatchedMovie}
  `);
}

export function unmarkEpisodesSql(userId: string, episodeIds: readonly string[]): SQL {
  const ids = sql.join(
    episodeIds.map((id) => sql`${id}::uuid`),
    sql`, `,
  );
  return sql`
    WITH unmarked AS (
      DELETE FROM ${schema.userEpisodeProgress} uep
      WHERE uep.user_id = ${userId} AND uep.episode_id IN (${ids})
      RETURNING uep.episode_id, uep.watched_at, uep.date_known
    ), reopened AS (
      SELECT
        sh.media_item_id,
        min(unmarked.watched_at) AS earliest_watched_at,
        bool_and(unmarked.date_known) AS dates_known
      FROM unmarked
      JOIN ${schema.episodes} e ON e.id = unmarked.episode_id
      JOIN ${schema.seasons} s ON s.id = e.season_id AND s.number <> ${SPECIALS_SEASON_NUMBER}
      JOIN ${schema.shows} sh ON sh.id = s.show_id
      GROUP BY sh.media_item_id
    )
    DELETE FROM ${schema.userViewings} viewing
    USING reopened
    WHERE viewing.user_id = ${userId}
      AND viewing.media_item_id = reopened.media_item_id
      AND NOT viewing.is_rewatch
      AND (
        NOT viewing.date_known
        OR NOT reopened.dates_known
        OR reopened.earliest_watched_at <= viewing.watched_at + ${IMPORTED_DAY_PRECISION}::interval
      )
      AND NOT EXISTS (
        SELECT 1 FROM ${schema.userViewings} repeat
        WHERE repeat.user_id = viewing.user_id
          AND repeat.media_item_id = viewing.media_item_id
          AND repeat.is_rewatch
          AND repeat.status <> 'stopped'
      )
  `;
}
