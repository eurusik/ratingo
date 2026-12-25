import { Inject, Injectable, Logger } from '@nestjs/common';

import { and, asc, eq, gt, gte, inArray, isNull, lt, lte, sql } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { MediaType } from '@/common/enums/media-type.enum';
import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import { SPECIALS_SEASON_NUMBER } from '@/modules/ingestion/domain/constants/episode-details.constants';
import {
  type AiringEpisode,
  type AiringEpisodesQuery,
  type IAiringEpisodesRepository,
  type ReleaseSample,
} from '@/modules/ingestion/domain/repositories/airing-episodes.repository.interface';

@Injectable()
export class AiringEpisodesRepository implements IAiringEpisodesRepository {
  private readonly logger = new Logger(AiringEpisodesRepository.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  findFirstOfEachRelease(query: AiringEpisodesQuery): Promise<AiringEpisode[]> {
    const { tmdbIds, from, to } = query;
    if (tmdbIds.length === 0) return Promise.resolve([]);

    return withDbError(
      'find airing episodes',
      this.logger,
      () =>
        this.db
          .selectDistinctOn([schema.episodes.airDate, schema.shows.id], {
            id: schema.episodes.id,
            tmdbId: schema.mediaItems.tmdbId,
            season: schema.seasons.number,
            episode: schema.episodes.number,
            airDate: sql<Date>`${schema.episodes.airDate}`.mapWith(schema.episodes.airDate),
            airDateDayOnly: schema.episodes.airDateDayOnly,
          })
          .from(schema.episodes)
          .innerJoin(schema.seasons, eq(schema.seasons.id, schema.episodes.seasonId))
          .innerJoin(schema.shows, eq(schema.shows.id, schema.episodes.showId))
          .innerJoin(schema.mediaItems, eq(schema.mediaItems.id, schema.shows.mediaItemId))
          .where(
            and(
              eq(schema.mediaItems.type, MediaType.SHOW),
              isNull(schema.mediaItems.deletedAt),
              inArray(schema.mediaItems.tmdbId, tmdbIds),
              gt(schema.seasons.number, SPECIALS_SEASON_NUMBER),
              gte(schema.episodes.airDate, from),
              lte(schema.episodes.airDate, to),
            ),
          )
          .orderBy(
            asc(schema.episodes.airDate),
            asc(schema.shows.id),
            asc(schema.seasons.number),
            asc(schema.episodes.number),
          ),
      { shows: tmdbIds.length },
    );
  }

  async saveReleaseSamples(samples: ReleaseSample[]): Promise<void> {
    if (samples.length === 0) return;

    await withDbError(
      'save release samples',
      this.logger,
      () => this.db.insert(schema.episodeReleaseSamples).values(samples).onConflictDoNothing(),
      { samples: samples.length },
    );
  }

  async deleteReleaseSamplesBefore(cutoff: Date): Promise<void> {
    await withDbError('delete old release samples', this.logger, () =>
      this.db
        .delete(schema.episodeReleaseSamples)
        .where(lt(schema.episodeReleaseSamples.sampledAt, cutoff)),
    );
  }
}
