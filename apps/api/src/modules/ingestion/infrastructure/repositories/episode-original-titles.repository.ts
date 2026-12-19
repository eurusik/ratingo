import { Inject, Injectable, Logger } from '@nestjs/common';

import { and, asc, eq, exists, gt, inArray, isNotNull, isNull, sql, type SQL } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { MediaType } from '@/common/enums/media-type.enum';
import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import { hasUkrainianEpisodeTitle, isSourceEpisodeTitle } from '@/database/episode-text-conditions';
import * as schema from '@/database/schema';
import {
  type EpisodeMissingOriginalTitle,
  type EpisodeOriginalTitleCandidate,
  type OriginalTitleFill,
  type StoredEpisodeOriginal,
} from '@/modules/ingestion/domain/models/episode-details.model';
import { type BackfillPage } from '@/modules/ingestion/domain/repositories/backfill-page.interface';
import { type IEpisodeOriginalTitlesRepository } from '@/modules/ingestion/domain/repositories/episode-original-titles.repository.interface';

const UPDATE_CHUNK_SIZE = 500;

function untranslatedTvMazeTitle(): SQL | undefined {
  return and(
    isNull(schema.episodes.originalTitle),
    isNull(schema.episodes.tmdbId),
    sql`NOT ${hasUkrainianEpisodeTitle(sql`${schema.episodes.title}`)}`,
    isSourceEpisodeTitle(sql`${schema.episodes.title}`),
  );
}
const COPY_CHUNK_SIZE = 5000;

@Injectable()
export class EpisodeOriginalTitlesRepository implements IEpisodeOriginalTitlesRepository {
  private readonly logger = new Logger(EpisodeOriginalTitlesRepository.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  async findCandidates({ cursor, limit }: BackfillPage): Promise<EpisodeOriginalTitleCandidate[]> {
    const conditions = [
      isNull(schema.mediaItems.deletedAt),
      isNull(schema.shows.episodeOriginalTitlesCheckedAt),
      exists(
        this.db
          .select({ id: schema.episodes.id })
          .from(schema.episodes)
          .where(
            and(eq(schema.episodes.showId, schema.shows.id), isNull(schema.episodes.originalTitle)),
          ),
      ),
    ];
    if (cursor) conditions.push(gt(schema.shows.id, cursor));

    const rows = await withDbError('find episode original title candidates', this.logger, () =>
      this.db
        .select({
          showId: schema.shows.id,
          tmdbId: schema.mediaItems.tmdbId,
          imdbId: schema.mediaItems.imdbId,
          title: schema.mediaItems.title,
          originalTitle: schema.mediaItems.originalTitle,
          releaseDate: schema.mediaItems.releaseDate,
        })
        .from(schema.shows)
        .innerJoin(schema.mediaItems, eq(schema.mediaItems.id, schema.shows.mediaItemId))
        .where(and(...conditions))
        .orderBy(asc(schema.shows.id))
        .limit(limit),
    );
    return rows.map(({ title, originalTitle, releaseDate, ...row }) => ({
      ...row,
      titles: [...new Set([originalTitle, title].filter((name): name is string => !!name))],
      firstAirYear: releaseDate ? releaseDate.getUTCFullYear() : null,
    }));
  }

  findEpisodesMissingOriginalTitle(showId: string): Promise<EpisodeMissingOriginalTitle[]> {
    return withDbError('find episodes missing original title', this.logger, () =>
      this.db
        .select({
          id: schema.episodes.id,
          seasonNumber: schema.seasons.number,
          number: schema.episodes.number,
          tmdbId: schema.episodes.tmdbId,
        })
        .from(schema.episodes)
        .innerJoin(schema.seasons, eq(schema.seasons.id, schema.episodes.seasonId))
        .where(and(eq(schema.episodes.showId, showId), isNull(schema.episodes.originalTitle)))
        .orderBy(asc(schema.seasons.number), asc(schema.episodes.number)),
    );
  }

  async findStoredOriginals(showTmdbId: number): Promise<StoredEpisodeOriginal[]> {
    const rows = await withDbError('find stored episode originals', this.logger, () =>
      this.db
        .select({
          tmdbId: schema.episodes.tmdbId,
          originalTitle: schema.episodes.originalTitle,
        })
        .from(schema.episodes)
        .innerJoin(schema.shows, eq(schema.shows.id, schema.episodes.showId))
        .innerJoin(schema.mediaItems, eq(schema.mediaItems.id, schema.shows.mediaItemId))
        .where(
          and(
            eq(schema.mediaItems.tmdbId, showTmdbId),
            eq(schema.mediaItems.type, MediaType.SHOW),
            isNotNull(schema.episodes.tmdbId),
          ),
        ),
    );
    return rows.flatMap(({ tmdbId, originalTitle }) =>
      tmdbId === null ? [] : [{ tmdbId, originalTitle }],
    );
  }

  async copyUntranslatedTvMazeTitles(): Promise<number> {
    let copied = 0;
    for (;;) {
      const batch = this.db
        .select({ id: schema.episodes.id })
        .from(schema.episodes)
        .where(untranslatedTvMazeTitle())
        .limit(COPY_CHUNK_SIZE);
      const rows = await withDbError('copy untranslated TVMaze episode titles', this.logger, () =>
        this.db
          .update(schema.episodes)
          .set({ originalTitle: sql`btrim(${schema.episodes.title})` })
          .where(and(inArray(schema.episodes.id, batch), untranslatedTvMazeTitle()))
          .returning({ id: schema.episodes.id }),
      );
      copied += rows.length;
      if (rows.length < COPY_CHUNK_SIZE) return copied;
    }
  }

  async fillOriginalTitles(fills: readonly OriginalTitleFill[]): Promise<number> {
    let applied = 0;
    for (let start = 0; start < fills.length; start += UPDATE_CHUNK_SIZE) {
      const chunk = fills.slice(start, start + UPDATE_CHUNK_SIZE);
      const rows = await withDbError('fill episode original titles', this.logger, () =>
        this.db.execute(sql`
          UPDATE ${schema.episodes} AS e
          SET original_title = v.original_title
          FROM (VALUES ${sql.join(
            chunk.map(({ id, originalTitle }) => sql`(${id}::uuid, ${originalTitle})`),
            sql`, `,
          )}) AS v(id, original_title)
          WHERE e.id = v.id
            AND e.original_title IS NULL
          RETURNING e.id
        `),
      );
      applied += rows.length;
    }
    return applied;
  }

  async markChecked(showId: string, checkedAt: Date): Promise<void> {
    await withDbError('mark episode original titles checked', this.logger, () =>
      this.db
        .update(schema.shows)
        .set({ episodeOriginalTitlesCheckedAt: checkedAt })
        .where(eq(schema.shows.id, showId)),
    );
  }
}
