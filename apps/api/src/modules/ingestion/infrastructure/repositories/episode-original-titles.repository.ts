import { Inject, Injectable, Logger } from '@nestjs/common';

import { and, asc, eq, exists, gt, inArray, isNotNull, isNull, sql, type SQL } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { MediaType } from '@/common/enums/media-type.enum';
import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import { hasUkrainianEpisodeTitle, isSourceEpisodeTitle } from '@/database/episode-text-conditions';
import * as schema from '@/database/schema';
import { sourceNameLanguage } from '@/database/script-conditions';
import {
  type EpisodeMissingOriginalTitle,
  type EpisodeOriginalTitleCandidate,
  type OriginalTitleFill,
  type StoredEpisodeOriginal,
} from '@/modules/ingestion/domain/models/episode-details.model';
import { type BackfillPage } from '@/modules/ingestion/domain/repositories/backfill-page.interface';
import { type IEpisodeOriginalTitlesRepository } from '@/modules/ingestion/domain/repositories/episode-original-titles.repository.interface';

const UPDATE_CHUNK_SIZE = 500;
const COPY_CHUNK_SIZE = 5000;

function isLiveShow(showId: SQL | typeof schema.episodes.showId): SQL {
  return sql`EXISTS (
    SELECT 1
    FROM ${schema.shows}
    JOIN ${schema.mediaItems} ON ${schema.mediaItems.id} = ${schema.shows.mediaItemId}
    WHERE ${schema.shows.id} = ${showId}
      AND ${schema.mediaItems.deletedAt} IS NULL
  )`;
}

function untranslatedTvMazeTitle(): SQL | undefined {
  return and(
    isLiveShow(schema.episodes.showId),
    isNull(schema.episodes.originalTitle),
    isNull(schema.episodes.tmdbId),
    sql`NOT ${hasUkrainianEpisodeTitle(sql`${schema.episodes.title}`)}`,
    isSourceEpisodeTitle(sql`${schema.episodes.title}`),
    isNotOurTitle(),
  );
}

function isNotOurTitle(): SQL {
  return sql`NOT EXISTS (
    SELECT 1
    FROM ${schema.catalogOverrides}
    JOIN ${schema.shows} ON ${schema.shows.mediaItemId} = ${schema.catalogOverrides.mediaItemId}
    JOIN ${schema.seasons} ON ${schema.seasons.id} = ${schema.episodes.seasonId}
    WHERE ${schema.shows.id} = ${schema.episodes.showId}
      AND ${schema.catalogOverrides.state} = 'active'
      AND ${schema.catalogOverrides.field} = 'episode.title'
      AND ${schema.catalogOverrides.seasonNumber} = ${schema.seasons.number}
      AND ${schema.catalogOverrides.episodeNumber} = ${schema.episodes.number}
  )`;
}

function showOriginalLanguage(): SQL {
  return sql`(
    SELECT ${schema.mediaItems.originalLanguage}
    FROM ${schema.shows}
    JOIN ${schema.mediaItems} ON ${schema.mediaItems.id} = ${schema.shows.mediaItemId}
    WHERE ${schema.shows.id} = ${schema.episodes.showId}
  )`;
}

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
          mediaItemId: schema.mediaItems.id,
          tmdbId: schema.mediaItems.tmdbId,
          imdbId: schema.mediaItems.imdbId,
          title: schema.mediaItems.title,
          originalTitle: schema.mediaItems.originalTitle,
          originalLanguage: schema.mediaItems.originalLanguage,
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
        .where(
          and(
            eq(schema.episodes.showId, showId),
            isNull(schema.episodes.originalTitle),
            isLiveShow(sql`${showId}::uuid`),
          ),
        )
        .orderBy(asc(schema.seasons.number), asc(schema.episodes.number)),
    );
  }

  async findStoredOriginals(showTmdbId: number): Promise<StoredEpisodeOriginal[]> {
    const rows = await withDbError('find stored episode originals', this.logger, () =>
      this.db
        .select({
          tmdbId: schema.episodes.tmdbId,
          originalTitle: schema.episodes.originalTitle,
          originalTitleLanguage: schema.episodes.originalTitleLanguage,
        })
        .from(schema.episodes)
        .innerJoin(schema.shows, eq(schema.shows.id, schema.episodes.showId))
        .innerJoin(schema.mediaItems, eq(schema.mediaItems.id, schema.shows.mediaItemId))
        .where(
          and(
            eq(schema.mediaItems.tmdbId, showTmdbId),
            eq(schema.mediaItems.type, MediaType.SHOW),
            isNull(schema.mediaItems.deletedAt),
            isNotNull(schema.episodes.tmdbId),
          ),
        ),
    );
    return rows.flatMap(({ tmdbId, ...original }) =>
      tmdbId === null ? [] : [{ tmdbId, ...original }],
    );
  }

  async copyUntranslatedTvMazeTitles(): Promise<number> {
    let copied = 0;
    let after: string | undefined;
    for (;;) {
      const batch = await withDbError('find untranslated TVMaze episode titles', this.logger, () =>
        this.db
          .select({ id: schema.episodes.id })
          .from(schema.episodes)
          .where(and(untranslatedTvMazeTitle(), after ? gt(schema.episodes.id, after) : undefined))
          .orderBy(asc(schema.episodes.id))
          .limit(COPY_CHUNK_SIZE),
      );
      if (batch.length === 0) return copied;
      const ids = batch.map(({ id }) => id);
      const rows = await withDbError('copy untranslated TVMaze episode titles', this.logger, () =>
        this.db
          .update(schema.episodes)
          .set({
            originalTitle: sql`btrim(${schema.episodes.title})`,
            originalTitleLanguage: sourceNameLanguage(
              sql`btrim(${schema.episodes.title})`,
              showOriginalLanguage(),
            ),
          })
          .where(and(inArray(schema.episodes.id, ids), untranslatedTvMazeTitle()))
          .returning({ id: schema.episodes.id }),
      );
      copied += rows.length;
      if (batch.length < COPY_CHUNK_SIZE) return copied;
      after = ids[ids.length - 1];
    }
  }

  async fillOriginalTitles(fills: readonly OriginalTitleFill[]): Promise<number> {
    let applied = 0;
    for (let start = 0; start < fills.length; start += UPDATE_CHUNK_SIZE) {
      const chunk = fills.slice(start, start + UPDATE_CHUNK_SIZE);
      const rows = await withDbError('fill episode original titles', this.logger, () =>
        this.db.execute(sql`
          UPDATE ${schema.episodes} AS e
          SET original_title = v.original_title,
            original_title_language = v.original_title_language
          FROM (VALUES ${sql.join(
            chunk.map(
              ({ id, originalTitle, originalTitleLanguage }) =>
                sql`(${id}::uuid, ${originalTitle}, ${originalTitleLanguage}::text)`,
            ),
            sql`, `,
          )}) AS v(id, original_title, original_title_language)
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
        .where(and(eq(schema.shows.id, showId), isLiveShow(sql`${showId}::uuid`))),
    );
  }
}
