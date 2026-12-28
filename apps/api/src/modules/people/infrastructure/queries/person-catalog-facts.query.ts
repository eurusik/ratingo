import { Inject, Injectable } from '@nestjs/common';

import { and, eq, sql, type SQL } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import {
  type CatalogTitleFacts,
  type LibraryTitleFacts,
} from '@/modules/people/domain/types/person-catalog-facts.types';
import {
  personCreditKeyOf,
  type PersonCreditKey,
} from '@/modules/people/domain/utils/person-credit-key';
import { utcDayOf } from '@/modules/people/domain/utils/utc-day';

import { libraryState } from './library-catalog.conditions';
import { notIneligibleCatalogTitle } from './shared/catalog-eligibility.condition';
import { catalogTitleStatus, isReadyCatalogItem } from './shared/catalog-title.conditions';

type Database = PostgresJsDatabase<typeof schema>;

const { mediaItems, mediaStats, movies, shows, userMediaState } = schema;

const catalogFactFields = {
  mediaType: mediaItems.type,
  titleTmdbId: mediaItems.tmdbId,
  mediaItemId: mediaItems.id,
  slug: mediaItems.slug,
  title: mediaItems.title,
  posterPath: mediaItems.posterPath,
  releaseDate: mediaItems.releaseDate,
  status: catalogTitleStatus,
  qualityScore: mediaStats.qualityScore,
  ratingImdb: mediaItems.ratingImdb,
  ratingRottenTomatoes: mediaItems.ratingRottenTomatoes,
};

interface CatalogFactRow {
  mediaItemId: string;
  slug: string;
  title: string;
  posterPath: string | null;
  releaseDate: Date | null;
  status: string | null;
  qualityScore: number | null;
  ratingImdb: number | null;
  ratingRottenTomatoes: number | null;
}

function titlesOf(keys: readonly PersonCreditKey[]): SQL {
  const rows = JSON.stringify(
    keys.map(({ mediaType, titleTmdbId }) => ({ media_type: mediaType, tmdb_id: titleTmdbId })),
  );
  return sql`(${mediaItems.type}, ${mediaItems.tmdbId}) IN (SELECT k.media_type, k.tmdb_id FROM jsonb_to_recordset(${rows}::jsonb) AS k(media_type media_type, tmdb_id int))`;
}

function toCatalogTitleFacts(row: CatalogFactRow): CatalogTitleFacts {
  return {
    mediaItemId: row.mediaItemId,
    slug: row.slug,
    title: row.title,
    posterPath: row.posterPath,
    releaseDate: row.releaseDate === null ? null : utcDayOf(row.releaseDate),
    status: row.status,
    qualityScore: row.qualityScore,
    ratingImdb: row.ratingImdb,
    ratingRottenTomatoes: row.ratingRottenTomatoes,
  };
}

@Injectable()
export class PersonCatalogFactsQuery {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: Database,
  ) {}

  async findTitles(keys: readonly PersonCreditKey[]): Promise<Map<string, CatalogTitleFacts>> {
    if (keys.length === 0) {
      return new Map();
    }
    const rows = await this.db
      .select(catalogFactFields)
      .from(mediaItems)
      .leftJoin(mediaStats, eq(mediaStats.mediaItemId, mediaItems.id))
      .leftJoin(movies, eq(movies.mediaItemId, mediaItems.id))
      .leftJoin(shows, eq(shows.mediaItemId, mediaItems.id))
      .where(and(titlesOf(keys), isReadyCatalogItem()));
    return new Map(rows.map((row) => [personCreditKeyOf(row), toCatalogTitleFacts(row)]));
  }

  async findLibraryTitles(
    keys: readonly PersonCreditKey[],
    userId: string,
  ): Promise<Map<string, LibraryTitleFacts>> {
    if (keys.length === 0) {
      return new Map();
    }
    const rows = await this.db
      .select({
        ...catalogFactFields,
        isEligible: sql<boolean>`${notIneligibleCatalogTitle(this.db)}`,
        state: libraryState,
      })
      .from(mediaItems)
      .leftJoin(mediaStats, eq(mediaStats.mediaItemId, mediaItems.id))
      .leftJoin(movies, eq(movies.mediaItemId, mediaItems.id))
      .leftJoin(shows, eq(shows.mediaItemId, mediaItems.id))
      .leftJoin(
        userMediaState,
        and(eq(userMediaState.mediaItemId, mediaItems.id), eq(userMediaState.userId, userId)),
      )
      .where(and(titlesOf(keys), isReadyCatalogItem()));
    return new Map(
      rows.map((row) => [
        personCreditKeyOf(row),
        { ...toCatalogTitleFacts(row), isEligible: row.isEligible, state: row.state },
      ]),
    );
  }
}
