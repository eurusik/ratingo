import { Inject, Injectable, Logger } from '@nestjs/common';

import { and, asc, eq, gte, isNull, sql, type SQL } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { IngestionStatus } from '@/common/enums/ingestion-status.enum';
import { MediaType } from '@/common/enums/media-type.enum';
import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import { excludeUnreleasedMovies } from '@/database/movie-release-conditions';
import * as schema from '@/database/schema';
import { hasCyrillicLetter } from '@/database/script-conditions';
import { anyOf } from '@/database/sql-conditions';
import {
  type ISitemapRepository,
  type SitemapCriteria,
  type SitemapItem,
} from '@/modules/catalog/domain/repositories/sitemap.repository.interface';

function hasOverview(): SQL {
  return sql`(${schema.mediaItems.overview} ~ '[^[:space:]]')`;
}

function isWorthListing({ minVoteCount, recentSince }: SitemapCriteria): SQL {
  return anyOf(
    hasOverview(),
    hasCyrillicLetter(sql`${schema.mediaItems.title}`),
    gte(schema.mediaItems.voteCount, minVoteCount),
    gte(schema.mediaItems.releaseDate, recentSince),
  );
}

@Injectable()
export class DrizzleSitemapRepository implements ISitemapRepository {
  private readonly logger = new Logger(DrizzleSitemapRepository.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  findReleasedMovies(releasedBy: Date, criteria: SitemapCriteria): Promise<SitemapItem[]> {
    return this.findReadyItems(
      MediaType.MOVIE,
      isWorthListing(criteria),
      excludeUnreleasedMovies(releasedBy),
    );
  }

  findReadyShows(criteria: SitemapCriteria): Promise<SitemapItem[]> {
    return this.findReadyItems(MediaType.SHOW, isWorthListing(criteria));
  }

  private findReadyItems(type: MediaType, ...conditions: SQL[]): Promise<SitemapItem[]> {
    return withDbError(`fetch ${type} sitemap items`, this.logger, () =>
      this.db
        .select({
          slug: schema.mediaItems.slug,
          updatedAt: schema.mediaItems.updatedAt,
        })
        .from(schema.mediaItems)
        .where(
          and(
            eq(schema.mediaItems.type, type),
            eq(schema.mediaItems.ingestionStatus, IngestionStatus.READY),
            isNull(schema.mediaItems.deletedAt),
            ...conditions,
          ),
        )
        .orderBy(asc(schema.mediaItems.slug)),
    );
  }
}
