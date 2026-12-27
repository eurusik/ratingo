import { Inject, Injectable, Logger } from '@nestjs/common';

import { sql } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { MediaType } from '@/common/enums/media-type.enum';
import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import { episodeAiredBy } from '@/database/episode-airing-conditions';
import * as schema from '@/database/schema';
import { SPECIALS_SEASON_NUMBER } from '@/modules/user-media/domain/constants/episode-progress.constants';
import { UP_NEXT_STATES } from '@/modules/user-media/domain/constants/up-next.constants';
import { type UpNextCandidate } from '@/modules/user-media/domain/entities/up-next.entity';
import { type IUpNextReaderPort } from '@/modules/user-media/domain/ports/up-next-reader.port';

import { toUpNextCandidate, type UpNextRow } from '../mappers/up-next.mapper';

import { rewatchNumberSql } from './rewatch.sql';

@Injectable()
export class UpNextQuery implements IUpNextReaderPort {
  private readonly logger = new Logger(UpNextQuery.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  async listCandidates(userId: string, now: Date): Promise<UpNextCandidate[]> {
    return withDbError(
      'list up next candidates',
      this.logger,
      async () => {
        const rows = await this.db.execute<UpNextRow>(this.buildQuery(userId, now));
        return Array.from(rows, toUpNextCandidate);
      },
      { userId },
    );
  }

  private buildQuery(userId: string, now: Date) {
    const hasAired = episodeAiredBy(now, {
      airDate: sql`se.air_date`,
      airDateDayOnly: sql`se.air_date_day_only`,
    });
    const states = sql.join(
      UP_NEXT_STATES.map((state) => sql`${state}`),
      sql`, `,
    );

    return sql`
      WITH candidates AS MATERIALIZED (
        SELECT mi.id AS media_item_id, mi.title, mi.slug, mi.poster_path, sh.id AS show_id,
          rewatch.id AS rewatch_id, rewatch.created_at AS rewatch_started_at
        FROM ${schema.userMediaState} ums
        JOIN ${schema.mediaItems} mi ON mi.id = ums.media_item_id
        JOIN ${schema.shows} sh ON sh.media_item_id = mi.id
        LEFT JOIN ${schema.userViewings} rewatch
          ON rewatch.user_id = ums.user_id
          AND rewatch.media_item_id = ums.media_item_id
          AND rewatch.status = 'active'
        WHERE ums.user_id = ${userId}
          AND ums.state IN (${states})
          AND mi.type = ${MediaType.SHOW}
          AND mi.deleted_at IS NULL
      ),
      show_episodes AS MATERIALIZED (
        SELECT e.show_id, e.id, e.season_id, s.number AS season_number, e.number AS episode_number,
          e.air_date, e.air_date_day_only,
          c.rewatch_id IS NULL OR repeated.episode_id IS NOT NULL AS is_in_pass,
          CASE WHEN c.rewatch_id IS NULL THEN uep.watched_at ELSE repeated.watched_at END
            AS watched_at
        FROM candidates c
        JOIN ${schema.episodes} e ON e.show_id = c.show_id
        JOIN ${schema.seasons} s ON s.id = e.season_id
        LEFT JOIN ${schema.userEpisodeProgress} uep
          ON uep.user_id = ${userId} AND uep.episode_id = e.id
        LEFT JOIN ${schema.userViewingEpisodes} repeated
          ON repeated.viewing_id = c.rewatch_id AND repeated.episode_id = e.id
      ),
      show_progress AS (
        SELECT show_id,
          max(watched_at) AS last_watched_at,
          max(ARRAY[season_number, episode_number]) FILTER (WHERE watched_at IS NOT NULL)
            AS last_watched_position,
          min(air_date) FILTER (
            WHERE season_number > ${SPECIALS_SEASON_NUMBER} AND NOT ${hasAired}
          ) AS next_air_date
        FROM show_episodes se
        GROUP BY show_id
      ),
      next_episodes AS MATERIALIZED (
        SELECT DISTINCT ON (se.show_id) se.show_id, se.id, se.season_id, se.season_number,
          se.episode_number, se.air_date, se.air_date_day_only,
          count(*) FILTER (WHERE ${hasAired}) OVER (PARTITION BY se.show_id)::int
            AS remaining_aired
        FROM show_episodes se
        JOIN show_progress sp ON sp.show_id = se.show_id
        WHERE se.season_number > ${SPECIALS_SEASON_NUMBER}
          AND se.is_in_pass
          AND se.watched_at IS NULL
          AND (
            sp.last_watched_position IS NULL
            OR ARRAY[se.season_number, se.episode_number] > sp.last_watched_position
          )
        ORDER BY se.show_id, se.season_number, se.episode_number
      )
      SELECT c.media_item_id, c.title, c.slug, c.poster_path,
        ne.id AS episode_id, ne.season_number, ne.episode_number,
        (extract(epoch FROM ne.air_date) * 1000)::bigint AS air_date_ms,
        ne.air_date_day_only,
        ne.remaining_aired,
        (extract(epoch FROM sp.next_air_date) * 1000)::bigint AS next_air_date_ms,
        (
          ne.episode_number >= COALESCE(NULLIF(season.episode_count, 0), ne.episode_number)
          AND NOT EXISTS (
            SELECT 1 FROM ${schema.episodes} later
            WHERE later.season_id = ne.season_id AND later.number > ne.episode_number
          )
        ) AS is_season_finale,
        (extract(epoch FROM COALESCE(sp.last_watched_at, c.rewatch_started_at)) * 1000)::bigint
          AS last_watched_at_ms,
        CASE WHEN c.rewatch_id IS NOT NULL THEN json_build_object(
          'viewingId', c.rewatch_id,
          'number', ${rewatchNumberSql(userId, sql`c.media_item_id`)}
        ) END AS rewatch
      FROM candidates c
      JOIN show_progress sp ON sp.show_id = c.show_id
      JOIN next_episodes ne ON ne.show_id = c.show_id
      JOIN ${schema.seasons} season ON season.id = ne.season_id
    `;
  }
}
