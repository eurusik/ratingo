import { and, eq, isNull, sql, type SQL } from 'drizzle-orm';

import { IngestionStatus } from '@/common/enums/ingestion-status.enum';
import * as schema from '@/database/schema';

export function isReadyCatalogItem(): SQL {
  return and(
    isNull(schema.mediaItems.deletedAt),
    eq(schema.mediaItems.ingestionStatus, IngestionStatus.READY),
  ) as SQL;
}

export function readyCatalogTitleOfCredit(credit: typeof schema.personCredits): SQL {
  return and(
    eq(schema.mediaItems.type, credit.mediaType),
    eq(schema.mediaItems.tmdbId, credit.titleTmdbId),
    isReadyCatalogItem(),
  ) as SQL;
}

export const catalogTitleStatus = sql<
  string | null
>`coalesce(${schema.movies.status}, ${schema.shows.status})`;
