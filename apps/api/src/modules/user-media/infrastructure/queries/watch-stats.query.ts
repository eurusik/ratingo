import { Inject, Injectable, Logger } from '@nestjs/common';

import { eq, inArray, sql, type SQL, type SQLWrapper } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { MediaType } from '@/common/enums/media-type.enum';
import { calendarDayFormatter } from '@/common/utils/date.util';
import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import { type WatchHistory } from '@/modules/user-media/domain/entities/watch-stats.entity';
import { type IWatchStatsReaderPort } from '@/modules/user-media/domain/ports/watch-stats-reader.port';
import { type UserMediaSummary } from '@/modules/user-media/domain/repositories/user-media-state.repository.interface';

import { toMediaSummary } from '../mappers/media-summary.mapper';
import {
  type TitleRewatchRow,
  toTitleRewatch,
  toWatchMark,
  type WatchMarkRow,
} from '../mappers/watch-stats.mapper';

import { episodeRowAiredByStoredTime, regularEpisodesOf } from './rewatch.sql';
import { mediaSummaryColumns } from './user-media-summary.sql';

const SECONDS_PER_DAY = 86_400;

@Injectable()
export class WatchStatsQuery implements IWatchStatsReaderPort {
  private readonly logger = new Logger(WatchStatsQuery.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  async readHistory(userId: string, timeZone: string): Promise<WatchHistory> {
    const dayOf = calendarDayFormatter(timeZone);
    return withDbError(
      'read watch history for statistics',
      this.logger,
      async () => {
        const [marks, rewatches] = await Promise.all([
          this.db.execute<WatchMarkRow>(watchMarksSql(userId)),
          this.db.execute<TitleRewatchRow>(titleRewatchesSql(userId)),
        ]);
        return {
          marks: Array.from(marks, (row) => toWatchMark(row, dayOf)),
          rewatches: Array.from(rewatches, (row) => toTitleRewatch(row, dayOf)),
        };
      },
      { userId },
    );
  }

  async findTitles(mediaItemIds: readonly string[]): Promise<Map<string, UserMediaSummary>> {
    if (mediaItemIds.length === 0) return new Map();
    return withDbError(
      'find titles for statistics',
      this.logger,
      async () => {
        const rows = await this.db
          .select(mediaSummaryColumns)
          .from(schema.mediaItems)
          .leftJoin(schema.mediaStats, eq(schema.mediaStats.mediaItemId, schema.mediaItems.id))
          .where(inArray(schema.mediaItems.id, [...mediaItemIds]));
        return new Map(rows.map((row) => [row.id, toMediaSummary(row)]));
      },
      { count: mediaItemIds.length },
    );
  }
}

function epochMillisSql(instant: SQLWrapper): SQL {
  return sql`floor(extract(epoch FROM ${instant}) * 1000)::double precision`;
}

function isDayOnlySql(watchedAt: SQLWrapper): SQL {
  return sql`extract(epoch FROM ${watchedAt}) % ${sql.raw(String(SECONDS_PER_DAY))} = 0`;
}

function showsWatchedWithoutEpisodesSql(userId: string): SQL {
  return sql`
    SELECT listed.id AS episode_id, viewing.watched_at, false AS is_day_only,
      viewing.date_known, false AS is_repeat
    FROM ${schema.userViewings} viewing
    JOIN ${schema.mediaItems} title
      ON title.id = viewing.media_item_id AND title.type = ${MediaType.SHOW}
    CROSS JOIN LATERAL (
      SELECT e.id FROM ${regularEpisodesOf(sql`viewing.media_item_id`)}
      WHERE ${episodeRowAiredByStoredTime(sql`viewing.watched_at`)}
        AND NOT EXISTS (
          SELECT 1 FROM ${schema.userEpisodeProgress} seen
          WHERE seen.episode_id = e.id AND seen.user_id = ${userId}
        )
    ) listed
    WHERE viewing.user_id = ${userId}
      AND NOT viewing.is_rewatch
      AND NOT EXISTS (
        SELECT 1 FROM ${regularEpisodesOf(sql`viewing.media_item_id`)}
        JOIN ${schema.userEpisodeProgress} seen ON seen.episode_id = e.id
        WHERE seen.user_id = ${userId} AND seen.watched_at <= viewing.watched_at
      )
  `;
}

function watchMarksSql(userId: string): SQL {
  return sql`
    WITH episode_marks AS (
      SELECT uep.episode_id, uep.watched_at, ${isDayOnlySql(sql`uep.watched_at`)} AS is_day_only,
        uep.date_known, false AS is_repeat
      FROM ${schema.userEpisodeProgress} uep
      WHERE uep.user_id = ${userId}
      UNION ALL
      SELECT repeated.episode_id, repeated.watched_at, ${isDayOnlySql(sql`repeated.watched_at`)},
        true, true
      FROM ${schema.userViewings} viewing
      JOIN ${schema.userViewingEpisodes} repeated ON repeated.viewing_id = viewing.id
      WHERE viewing.user_id = ${userId}
        AND viewing.is_rewatch
        AND repeated.watched_at IS NOT NULL
      UNION ALL
      ${showsWatchedWithoutEpisodesSql(userId)}
    ),
    watched_episodes AS MATERIALIZED (
      SELECT e.show_id, mark.watched_at, mark.is_day_only, mark.date_known, mark.is_repeat,
        NULLIF(e.runtime, 0) AS runtime
      FROM episode_marks mark
      JOIN ${schema.episodes} e ON e.id = mark.episode_id
    ),
    show_runtimes AS (
      SELECT e.show_id, round(avg(e.runtime))::int AS runtime
      FROM ${schema.episodes} e
      WHERE e.runtime > 0
        AND e.show_id IN (SELECT show_id FROM watched_episodes WHERE runtime IS NULL)
      GROUP BY e.show_id
    ),
    show_marks AS (
      SELECT watched.show_id, watched.watched_at, watched.is_day_only, watched.date_known,
        watched.is_repeat,
        count(*)::int AS count,
        COALESCE(sum(COALESCE(watched.runtime, usual.runtime)), 0)::int AS minutes,
        (count(*) FILTER (WHERE COALESCE(watched.runtime, usual.runtime) IS NULL))::int AS untimed
      FROM watched_episodes watched
      LEFT JOIN show_runtimes usual ON usual.show_id = watched.show_id
      GROUP BY watched.show_id, watched.watched_at, watched.is_day_only, watched.date_known,
        watched.is_repeat
    )
    SELECT mi.id AS media_item_id, mi.type,
      ${epochMillisSql(sql`mark.watched_at`)} AS watched_at_ms,
      mark.is_day_only,
      mark.date_known, mark.is_repeat, mark.count, mark.minutes, mark.untimed
    FROM show_marks mark
    JOIN ${schema.shows} sh ON sh.id = mark.show_id
    JOIN ${schema.mediaItems} mi ON mi.id = sh.media_item_id
    WHERE mi.deleted_at IS NULL
    UNION ALL
    SELECT mi.id, mi.type,
      ${epochMillisSql(sql`viewing.watched_at`)},
      ${isDayOnlySql(sql`viewing.watched_at`)},
      viewing.date_known, viewing.is_rewatch, 1,
      COALESCE(m.runtime, 0),
      (COALESCE(m.runtime, 0) = 0)::int
    FROM ${schema.userViewings} viewing
    JOIN ${schema.mediaItems} mi ON mi.id = viewing.media_item_id
    LEFT JOIN ${schema.movies} m ON m.media_item_id = mi.id
    WHERE viewing.user_id = ${userId}
      AND viewing.status = 'finished'
      AND mi.type = ${MediaType.MOVIE}
      AND mi.deleted_at IS NULL
  `;
}

function titleRewatchesSql(userId: string): SQL {
  return sql`
    SELECT viewing.media_item_id,
      ${epochMillisSql(sql`viewing.watched_at`)} AS watched_at_ms,
      viewing.date_known
    FROM ${schema.userViewings} viewing
    JOIN ${schema.mediaItems} mi ON mi.id = viewing.media_item_id
    WHERE viewing.user_id = ${userId}
      AND viewing.is_rewatch
      AND viewing.status = 'finished'
      AND mi.deleted_at IS NULL
  `;
}
