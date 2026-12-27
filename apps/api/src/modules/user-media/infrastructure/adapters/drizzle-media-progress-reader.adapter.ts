import { Inject, Injectable, Logger } from '@nestjs/common';

import { and, desc, eq, gt, inArray, sql } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { MediaType } from '@/common/enums/media-type.enum';
import { firstOrUndefined } from '@/common/utils/array.utils';
import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import { ONGOING_SHOW_STATUSES } from '@/modules/user-media/domain/constants/show-status.constants';
import {
  USER_MEDIA_HISTORY_STATES,
  USER_MEDIA_STATE,
} from '@/modules/user-media/domain/entities/user-media-state.entity';
import type {
  IMediaProgressReader,
  MediaProgress,
  TrackedTitleCounts,
} from '@/modules/user-media/domain/ports/media-progress-reader.port';

import { activeRewatchIdSql } from '../queries/rewatch.sql';

@Injectable()
export class DrizzleMediaProgressReaderAdapter implements IMediaProgressReader {
  private readonly logger = new Logger(DrizzleMediaProgressReaderAdapter.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  async getProgress(userId: string, mediaItemId: string): Promise<MediaProgress | null> {
    return withDbError(
      'get media progress',
      this.logger,
      async () => {
        const item = firstOrUndefined(
          await this.db
            .select({
              type: schema.mediaItems.type,
              state: schema.userMediaState.state,
              isShowOver: sql<boolean>`NOT COALESCE(${inArray(schema.shows.status, [...ONGOING_SHOW_STATUSES])}, false)`,
              isRewatching: sql<boolean>`${activeRewatchIdSql(userId, schema.mediaItems.id)} IS NOT NULL`,
            })
            .from(schema.mediaItems)
            .leftJoin(schema.shows, eq(schema.shows.mediaItemId, schema.mediaItems.id))
            .leftJoin(
              schema.userMediaState,
              and(
                eq(schema.userMediaState.mediaItemId, schema.mediaItems.id),
                eq(schema.userMediaState.userId, userId),
              ),
            )
            .where(eq(schema.mediaItems.id, mediaItemId))
            .limit(1),
        );
        if (!item) return null;

        if (item.type === MediaType.MOVIE) {
          return item.state
            ? { kind: 'movie', watched: item.state === USER_MEDIA_STATE.COMPLETED }
            : null;
        }

        const furthest = firstOrUndefined(
          await this.db
            .select({ season: schema.seasons.number, episode: schema.episodes.number })
            .from(schema.userEpisodeProgress)
            .innerJoin(
              schema.episodes,
              eq(schema.userEpisodeProgress.episodeId, schema.episodes.id),
            )
            .innerJoin(schema.seasons, eq(schema.episodes.seasonId, schema.seasons.id))
            .innerJoin(schema.shows, eq(schema.episodes.showId, schema.shows.id))
            .where(
              and(
                eq(schema.userEpisodeProgress.userId, userId),
                eq(schema.shows.mediaItemId, mediaItemId),
                gt(schema.seasons.number, 0),
              ),
            )
            .orderBy(desc(schema.seasons.number), desc(schema.episodes.number))
            .limit(1),
        );

        if (!item.state && !furthest) return null;

        return {
          kind: 'show',
          season: furthest?.season ?? null,
          episode: furthest?.episode ?? null,
          finished:
            item.state === USER_MEDIA_STATE.COMPLETED ||
            (item.isRewatching && (item.isShowOver || !furthest)),
        };
      },
      { userId, mediaItemId },
    );
  }

  async countTracked(userId: string): Promise<TrackedTitleCounts> {
    return withDbError(
      'count tracked titles',
      this.logger,
      async () => {
        const rows = await this.db
          .select({ type: schema.mediaItems.type, count: sql<number>`count(*)::int` })
          .from(schema.userMediaState)
          .innerJoin(schema.mediaItems, eq(schema.mediaItems.id, schema.userMediaState.mediaItemId))
          .where(
            and(
              eq(schema.userMediaState.userId, userId),
              inArray(schema.userMediaState.state, USER_MEDIA_HISTORY_STATES),
            ),
          )
          .groupBy(schema.mediaItems.type);

        const counts: TrackedTitleCounts = { shows: 0, movies: 0 };
        for (const row of rows) {
          if (row.type === MediaType.SHOW) counts.shows = Number(row.count);
          if (row.type === MediaType.MOVIE) counts.movies = Number(row.count);
        }
        return counts;
      },
      { userId },
    );
  }
}
