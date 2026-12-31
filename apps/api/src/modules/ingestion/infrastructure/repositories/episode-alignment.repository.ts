import { Inject, Injectable, Logger } from '@nestjs/common';

import { and, asc, eq, exists, gt, isNotNull, isNull, lt, or, sql } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { MediaType } from '@/common/enums/media-type.enum';
import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import { SPECIALS_SEASON_NUMBER } from '@/modules/ingestion/domain/constants/episode-details.constants';
import {
  type EpisodePairRecord,
  type ShowEpisodeAlignment,
  type StoredShowAlignment,
} from '@/modules/ingestion/domain/models/episode-alignment.model';
import { type PlacedEpisode } from '@/modules/ingestion/domain/models/season-layout.model';
import { type StoredTvMazeShowLookup } from '@/modules/ingestion/domain/models/tvmaze-show-lookup.model';
import { type BackfillPage } from '@/modules/ingestion/domain/repositories/backfill-page.interface';
import {
  type EpisodeAlignmentCandidate,
  type IEpisodeAlignmentRepository,
} from '@/modules/ingestion/domain/repositories/episode-alignment.repository.interface';

const INSERT_CHUNK_SIZE = 1000;

@Injectable()
export class EpisodeAlignmentRepository implements IEpisodeAlignmentRepository {
  private readonly logger = new Logger(EpisodeAlignmentRepository.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  async findShowId(tmdbId: number): Promise<string | null> {
    const rows = await withDbError('find show id for episode alignment', this.logger, () =>
      this.db
        .select({ showId: schema.shows.id })
        .from(schema.shows)
        .innerJoin(schema.mediaItems, eq(schema.mediaItems.id, schema.shows.mediaItemId))
        .where(
          and(eq(schema.mediaItems.tmdbId, tmdbId), eq(schema.mediaItems.type, MediaType.SHOW)),
        )
        .limit(1),
    );
    return rows.at(0)?.showId ?? null;
  }

  async findTvMazeLookup(showId: string): Promise<StoredTvMazeShowLookup | null> {
    const rows = await withDbError('find TVMaze lookup for episode alignment', this.logger, () =>
      this.db
        .select({
          mediaItemId: schema.mediaItems.id,
          imdbId: schema.mediaItems.imdbId,
          title: schema.mediaItems.title,
          originalTitle: schema.mediaItems.originalTitle,
          releaseDate: schema.mediaItems.releaseDate,
        })
        .from(schema.shows)
        .innerJoin(schema.mediaItems, eq(schema.mediaItems.id, schema.shows.mediaItemId))
        .where(eq(schema.shows.id, showId))
        .limit(1),
    );
    return rows.at(0) ?? null;
  }

  findPlacedEpisodes(tmdbId: number): Promise<PlacedEpisode[]> {
    const progress = this.db
      .select({ episodeId: schema.userEpisodeProgress.episodeId })
      .from(schema.userEpisodeProgress)
      .where(eq(schema.userEpisodeProgress.episodeId, schema.episodes.id));
    const viewings = this.db
      .select({ episodeId: schema.userViewingEpisodes.episodeId })
      .from(schema.userViewingEpisodes)
      .where(
        and(
          eq(schema.userViewingEpisodes.episodeId, schema.episodes.id),
          isNotNull(schema.userViewingEpisodes.watchedAt),
        ),
      );
    return withDbError('find placed episodes for season layout', this.logger, () =>
      this.db
        .select({
          seasonNumber: schema.seasons.number,
          number: schema.episodes.number,
          airDate: schema.episodes.airDate,
          watched: sql<boolean>`(${exists(progress)} OR ${exists(viewings)})`,
        })
        .from(schema.episodes)
        .innerJoin(schema.seasons, eq(schema.seasons.id, schema.episodes.seasonId))
        .innerJoin(schema.shows, eq(schema.shows.id, schema.episodes.showId))
        .innerJoin(schema.mediaItems, eq(schema.mediaItems.id, schema.shows.mediaItemId))
        .where(
          and(
            eq(schema.mediaItems.tmdbId, tmdbId),
            eq(schema.mediaItems.type, MediaType.SHOW),
            gt(schema.seasons.number, SPECIALS_SEASON_NUMBER),
          ),
        ),
    );
  }

  find(showId: string): Promise<StoredShowAlignment | null> {
    return withDbError('find show episode alignment', this.logger, () =>
      this.db.transaction(async (tx) => {
        const alignment = (
          await tx
            .select()
            .from(schema.showEpisodeAlignments)
            .where(eq(schema.showEpisodeAlignments.showId, showId))
            .limit(1)
        ).at(0);
        if (!alignment) return null;

        const pairs = await tx
          .select({
            seasonNumber: schema.seasons.number,
            number: schema.episodes.number,
            tmdbEpisodeId: schema.episodeTmdbPairs.tmdbEpisodeId,
            tmdbSeason: schema.episodeTmdbPairs.tmdbSeason,
            tmdbNumber: schema.episodeTmdbPairs.tmdbNumber,
            part: schema.episodeTmdbPairs.part,
            method: schema.episodeTmdbPairs.method,
            confidence: schema.episodeTmdbPairs.confidence,
          })
          .from(schema.episodeTmdbPairs)
          .innerJoin(schema.episodes, eq(schema.episodes.id, schema.episodeTmdbPairs.episodeId))
          .innerJoin(schema.seasons, eq(schema.seasons.id, schema.episodes.seasonId))
          .where(eq(schema.episodeTmdbPairs.showId, showId))
          .orderBy(asc(schema.seasons.number), asc(schema.episodes.number));

        return {
          alignment: {
            oursFingerprint: alignment.oursFingerprint,
            tmdbFingerprints: alignment.tmdbFingerprints,
            version: alignment.algorithmVersion,
            aired: alignment.aired,
            paired: alignment.paired,
          },
          pairs,
        };
      }),
    );
  }

  async save(
    showId: string,
    alignment: ShowEpisodeAlignment,
    pairs: readonly EpisodePairRecord[],
    alignedAt: Date,
  ): Promise<number> {
    return withDbError('save show episode alignment', this.logger, () =>
      this.db.transaction(async (tx) => {
        let stored = 0;
        await tx.delete(schema.episodeTmdbPairs).where(eq(schema.episodeTmdbPairs.showId, showId));
        for (let start = 0; start < pairs.length; start += INSERT_CHUNK_SIZE) {
          const chunk = pairs.slice(start, start + INSERT_CHUNK_SIZE);
          const inserted = await tx.execute(sql`
            INSERT INTO ${schema.episodeTmdbPairs}
              (episode_id, show_id, tmdb_episode_id, tmdb_season, tmdb_number, part, method, confidence)
            SELECT e.id, ${showId}::uuid, v.tmdb_episode_id, v.tmdb_season, v.tmdb_number,
              v.part, v.method, v.confidence
            FROM (VALUES ${sql.join(
              chunk.map(
                (pair) =>
                  sql`(${pair.seasonNumber}::int, ${pair.number}::int, ${pair.tmdbEpisodeId}::int,
                    ${pair.tmdbSeason}::int, ${pair.tmdbNumber}::int, ${pair.part}::int,
                    ${pair.method}::text, ${pair.confidence}::real)`,
              ),
              sql`, `,
            )}) AS v(season_number, number, tmdb_episode_id, tmdb_season, tmdb_number, part,
              method, confidence)
            JOIN ${schema.seasons} s ON s.show_id = ${showId}::uuid AND s.number = v.season_number
            JOIN ${schema.episodes} e ON e.season_id = s.id AND e.number = v.number
            ON CONFLICT DO NOTHING
            RETURNING 1
          `);
          stored += inserted.length;
        }
        const values = {
          oursFingerprint: alignment.oursFingerprint,
          tmdbFingerprints: alignment.tmdbFingerprints,
          algorithmVersion: alignment.version,
          aired: alignment.aired,
          paired: alignment.paired,
          alignedAt,
        };
        await tx
          .insert(schema.showEpisodeAlignments)
          .values({ showId, ...values })
          .onConflictDoUpdate({ target: schema.showEpisodeAlignments.showId, set: values });
        return stored;
      }),
    );
  }

  findOutdated(
    { cursor, limit }: BackfillPage,
    version: number,
  ): Promise<EpisodeAlignmentCandidate[]> {
    const tvMazeEpisodes = this.db
      .select({ id: schema.episodes.id })
      .from(schema.episodes)
      .innerJoin(schema.seasons, eq(schema.seasons.id, schema.episodes.seasonId))
      .where(
        and(
          eq(schema.episodes.showId, schema.shows.id),
          gt(schema.seasons.number, SPECIALS_SEASON_NUMBER),
          isNull(schema.episodes.tmdbId),
        ),
      );
    const conditions = [
      isNull(schema.mediaItems.deletedAt),
      isNotNull(schema.mediaItems.imdbId),
      exists(tvMazeEpisodes),
      or(
        isNull(schema.showEpisodeAlignments.showId),
        lt(schema.showEpisodeAlignments.algorithmVersion, version),
      ),
    ];
    if (cursor) conditions.push(gt(schema.shows.id, cursor));

    return withDbError('find outdated episode alignments', this.logger, () =>
      this.db
        .select({ showId: schema.shows.id, tmdbId: schema.mediaItems.tmdbId })
        .from(schema.shows)
        .innerJoin(schema.mediaItems, eq(schema.mediaItems.id, schema.shows.mediaItemId))
        .leftJoin(
          schema.showEpisodeAlignments,
          eq(schema.showEpisodeAlignments.showId, schema.shows.id),
        )
        .where(and(...conditions))
        .orderBy(asc(schema.shows.id))
        .limit(limit),
    );
  }
}
