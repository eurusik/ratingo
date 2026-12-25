import { Inject, Injectable, Logger } from '@nestjs/common';

import { and, eq, inArray, ne, sql } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { firstOrUndefined } from '@/common/utils/array.utils';
import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import { episodeAiredBy } from '@/database/episode-airing-conditions';
import * as schema from '@/database/schema';
import { episodeAiredFrom, type EpisodeAirDate } from '@/modules/shared/episode-airing';
import { SPECIALS_SEASON_NUMBER } from '@/modules/user-media/domain/constants/episode-progress.constants';
import { type ImportedEpisode } from '@/modules/user-media/domain/constants/import.constants';
import {
  type EpisodeBatchValidation,
  type EpisodeMediaInfo,
  type IEpisodeProgressRepository,
  type NumberedEpisode,
  type SeasonProgressInfo,
} from '@/modules/user-media/domain/repositories/episode-progress.repository.interface';

const EPISODE_LOOKUP_CHUNK = 500;

function withAiredFrom<Row extends EpisodeAirDate>({
  airDate,
  airDateDayOnly,
  ...row
}: Row): Omit<Row, keyof EpisodeAirDate> & { airedFrom: Date | null } {
  return { ...row, airedFrom: episodeAiredFrom({ airDate, airDateDayOnly }) };
}

@Injectable()
export class DrizzleEpisodeProgressRepository implements IEpisodeProgressRepository {
  private readonly logger = new Logger(DrizzleEpisodeProgressRepository.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  async markWatched(userId: string, episodeId: string): Promise<void> {
    return withDbError(
      'mark episode as watched',
      this.logger,
      () =>
        this.db
          .insert(schema.userEpisodeProgress)
          .values({
            userId,
            episodeId,
            watchedAt: new Date(),
          })
          .onConflictDoNothing()
          .then(() => undefined),
      { userId, episodeId },
    );
  }

  async markUnwatched(userId: string, episodeId: string): Promise<void> {
    return withDbError(
      'mark episode as unwatched',
      this.logger,
      () =>
        this.db
          .delete(schema.userEpisodeProgress)
          .where(
            and(
              eq(schema.userEpisodeProgress.userId, userId),
              eq(schema.userEpisodeProgress.episodeId, episodeId),
            ),
          )
          .then(() => undefined),
      { userId, episodeId },
    );
  }

  async markManyWatched(
    userId: string,
    episodeIds: string[],
    watchedAt?: ReadonlyMap<string, Date>,
  ): Promise<void> {
    if (episodeIds.length === 0) return;
    const now = new Date();
    return withDbError(
      'mark episodes as watched',
      this.logger,
      () =>
        this.db
          .insert(schema.userEpisodeProgress)
          .values(
            episodeIds.map((episodeId) => ({
              userId,
              episodeId,
              watchedAt: watchedAt?.get(episodeId) ?? now,
            })),
          )
          .onConflictDoNothing()
          .then(() => undefined),
      { userId, count: episodeIds.length },
    );
  }

  async findEpisodesByNumbers(
    mediaItemId: string,
    episodes: readonly ImportedEpisode[],
  ): Promise<NumberedEpisode[]> {
    if (episodes.length === 0) return [];
    return withDbError(
      'find episodes by season and episode number',
      this.logger,
      async () => {
        const found: NumberedEpisode[] = [];
        for (let i = 0; i < episodes.length; i += EPISODE_LOOKUP_CHUNK) {
          const chunk = episodes.slice(i, i + EPISODE_LOOKUP_CHUNK);
          const numbers = sql.join(
            chunk.map(({ season, episode }) => sql`(${season}::int, ${episode}::int)`),
            sql`, `,
          );
          const rows = await this.db
            .select({
              episodeId: schema.episodes.id,
              airDate: schema.episodes.airDate,
              airDateDayOnly: schema.episodes.airDateDayOnly,
              seasonNumber: schema.seasons.number,
              episodeNumber: schema.episodes.number,
            })
            .from(schema.episodes)
            .innerJoin(schema.seasons, eq(schema.episodes.seasonId, schema.seasons.id))
            .innerJoin(schema.shows, eq(schema.episodes.showId, schema.shows.id))
            .where(
              and(
                eq(schema.shows.mediaItemId, mediaItemId),
                sql`(${schema.seasons.number}, ${schema.episodes.number}) IN (${numbers})`,
              ),
            );
          found.push(...rows.map(withAiredFrom));
        }
        return found;
      },
      { mediaItemId, count: episodes.length },
    );
  }

  async findAiredRegularEpisodeIds(mediaItemId: string, asOf: Date): Promise<string[]> {
    return withDbError(
      'find aired regular episodes of a show',
      this.logger,
      async () => {
        const rows = await this.db
          .select({ episodeId: schema.episodes.id })
          .from(schema.episodes)
          .innerJoin(schema.seasons, eq(schema.episodes.seasonId, schema.seasons.id))
          .innerJoin(schema.shows, eq(schema.episodes.showId, schema.shows.id))
          .where(
            and(
              eq(schema.shows.mediaItemId, mediaItemId),
              ne(schema.seasons.number, SPECIALS_SEASON_NUMBER),
              episodeAiredBy(asOf),
            ),
          );
        return rows.map((row) => row.episodeId);
      },
      { mediaItemId },
    );
  }

  async markManyUnwatched(userId: string, episodeIds: string[]): Promise<void> {
    if (episodeIds.length === 0) return;
    return withDbError(
      'mark episodes as unwatched',
      this.logger,
      () =>
        this.db
          .delete(schema.userEpisodeProgress)
          .where(
            and(
              eq(schema.userEpisodeProgress.userId, userId),
              inArray(schema.userEpisodeProgress.episodeId, episodeIds),
            ),
          )
          .then(() => undefined),
      { userId, count: episodeIds.length },
    );
  }

  async getWatchedEpisodeIds(userId: string, showId: string): Promise<string[]> {
    return withDbError(
      'get watched episode IDs',
      this.logger,
      async () => {
        const rows = await this.db
          .select({
            episodeId: schema.userEpisodeProgress.episodeId,
          })
          .from(schema.userEpisodeProgress)
          .innerJoin(schema.episodes, eq(schema.userEpisodeProgress.episodeId, schema.episodes.id))
          .where(
            and(eq(schema.userEpisodeProgress.userId, userId), eq(schema.episodes.showId, showId)),
          );

        return rows.map((r) => r.episodeId);
      },
      { userId, showId },
    );
  }

  async getShowProgress(userId: string, showId: string, asOf: Date): Promise<SeasonProgressInfo[]> {
    return withDbError(
      'get show progress',
      this.logger,
      async () => {
        // Single query: all episodes with watched flag via correlated subquery
        const rows = await this.db
          .select({
            seasonNumber: schema.seasons.number,
            episodeId: schema.episodes.id,
            isWatched: sql<boolean>`
            EXISTS (
              SELECT 1 FROM ${schema.userEpisodeProgress}
              WHERE ${schema.userEpisodeProgress.episodeId} = ${schema.episodes.id}
              AND ${schema.userEpisodeProgress.userId} = ${userId}
            )
          `.as('is_watched'),
          })
          .from(schema.seasons)
          .innerJoin(schema.episodes, eq(schema.episodes.seasonId, schema.seasons.id))
          .where(and(eq(schema.seasons.showId, showId), episodeAiredBy(asOf)))
          .orderBy(schema.seasons.number, schema.episodes.number);

        const seasonMap = new Map<
          number,
          { total: number; watched: number; watchedIds: string[] }
        >();

        for (const row of rows) {
          const existing = seasonMap.get(row.seasonNumber) ?? {
            total: 0,
            watched: 0,
            watchedIds: [],
          };
          existing.total++;
          if (row.isWatched) {
            existing.watched++;
            existing.watchedIds.push(row.episodeId);
          }
          seasonMap.set(row.seasonNumber, existing);
        }

        const result: SeasonProgressInfo[] = [];
        for (const [seasonNumber, data] of seasonMap) {
          result.push({
            seasonNumber,
            watchedCount: data.watched,
            totalCount: data.total,
            watchedEpisodeIds: data.watchedIds,
          });
        }

        return result.sort((a, b) => a.seasonNumber - b.seasonNumber);
      },
      { userId, showId },
    );
  }

  async validateEpisodeBatch(episodeIds: string[], asOf: Date): Promise<EpisodeBatchValidation> {
    if (episodeIds.length === 0) return { existingCount: 0, distinctShowCount: 0, unairedCount: 0 };
    return withDbError(
      'validate episode batch',
      this.logger,
      async () => {
        const row = firstOrUndefined(
          await this.db
            .select({
              existingCount: sql<number>`count(*)::int`,
              distinctShowCount: sql<number>`count(distinct ${schema.episodes.showId})::int`,
              unairedCount: sql<number>`(count(*) - count(*) filter (where ${episodeAiredBy(asOf)}))::int`,
            })
            .from(schema.episodes)
            .where(inArray(schema.episodes.id, episodeIds)),
        );

        return {
          existingCount: Number(row?.existingCount ?? 0),
          distinctShowCount: Number(row?.distinctShowCount ?? 0),
          unairedCount: Number(row?.unairedCount ?? 0),
        };
      },
      { count: episodeIds.length },
    );
  }

  async getEpisodeMediaInfo(episodeId: string): Promise<EpisodeMediaInfo | null> {
    return withDbError(
      'get episode media info',
      this.logger,
      async () => {
        const rows = await this.db
          .select({
            episodeId: schema.episodes.id,
            showId: schema.episodes.showId,
            mediaItemId: schema.shows.mediaItemId,
            seasonNumber: schema.seasons.number,
            episodeNumber: schema.episodes.number,
            airDate: schema.episodes.airDate,
            airDateDayOnly: schema.episodes.airDateDayOnly,
          })
          .from(schema.episodes)
          .innerJoin(schema.seasons, eq(schema.episodes.seasonId, schema.seasons.id))
          .innerJoin(schema.shows, eq(schema.episodes.showId, schema.shows.id))
          .where(eq(schema.episodes.id, episodeId))
          .limit(1);

        return rows[0] ? withAiredFrom(rows[0]) : null;
      },
      { episodeId },
    );
  }

  async countWatchedForMedia(userId: string, mediaItemId: string): Promise<number> {
    return withDbError(
      'count watched episodes for media',
      this.logger,
      async () => {
        const row = firstOrUndefined(
          await this.db
            .select({ count: sql<number>`count(*)::int` })
            .from(schema.userEpisodeProgress)
            .innerJoin(
              schema.episodes,
              eq(schema.userEpisodeProgress.episodeId, schema.episodes.id),
            )
            .innerJoin(schema.shows, eq(schema.episodes.showId, schema.shows.id))
            .where(
              and(
                eq(schema.userEpisodeProgress.userId, userId),
                eq(schema.shows.mediaItemId, mediaItemId),
              ),
            ),
        );
        return row?.count ?? 0;
      },
      { userId, mediaItemId },
    );
  }

  async deleteAllForMedia(userId: string, mediaItemId: string): Promise<void> {
    return withDbError(
      'delete episode progress for media',
      this.logger,
      async () => {
        await this.db
          .delete(schema.userEpisodeProgress)
          .where(
            and(
              eq(schema.userEpisodeProgress.userId, userId),
              inArray(
                schema.userEpisodeProgress.episodeId,
                this.db
                  .select({ id: schema.episodes.id })
                  .from(schema.episodes)
                  .innerJoin(schema.shows, eq(schema.episodes.showId, schema.shows.id))
                  .where(eq(schema.shows.mediaItemId, mediaItemId)),
              ),
            ),
          );
      },
      { userId, mediaItemId },
    );
  }
}
