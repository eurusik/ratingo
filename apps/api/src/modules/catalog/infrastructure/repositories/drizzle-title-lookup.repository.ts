import { Inject, Injectable, Logger } from '@nestjs/common';

import { and, desc, eq, isNull, type SQL, sql } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { IngestionStatus } from '@/common/enums/ingestion-status.enum';
import { type MediaType } from '@/common/enums/media-type.enum';
import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import { type ITitleLookupRepository } from '@/modules/catalog/domain/repositories/title-lookup.repository.interface';
import { type TitleSlugMatch } from '@/modules/catalog/domain/types/title-resolution.types';

const media = schema.mediaItems;

const TITLE_SLUG_MATCH_FIELDS = {
  slug: media.slug,
  tmdbId: media.tmdbId,
  title: media.title,
  ingestionStatus: media.ingestionStatus,
};

@Injectable()
export class DrizzleTitleLookupRepository implements ITitleLookupRepository {
  private readonly logger = new Logger(DrizzleTitleLookupRepository.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  findBySlug(type: MediaType, slug: string): Promise<TitleSlugMatch | null> {
    return this.findOne('find title by slug', eq(media.slug, slug), { type, slug }, type);
  }

  findByTmdbId(type: MediaType, tmdbId: number): Promise<TitleSlugMatch | null> {
    return this.findOne('find title by tmdb id', eq(media.tmdbId, tmdbId), { type, tmdbId }, type);
  }

  findReadySlugByOriginalTitle(type: MediaType, titleWords: string): Promise<string | null> {
    return withDbError(
      'find ready title by original title',
      this.logger,
      async () => {
        const rows = await this.db
          .select({ slug: media.slug })
          .from(media)
          .where(
            and(
              eq(media.type, type),
              eq(media.ingestionStatus, IngestionStatus.READY),
              isNull(media.deletedAt),
              sql`title_norm(${media.originalTitle}) = ${titleWords}`,
            ),
          )
          .orderBy(desc(media.popularity), media.id)
          .limit(1);
        return rows.at(0)?.slug ?? null;
      },
      { type, titleWords },
    );
  }

  private findOne(
    operation: string,
    match: SQL,
    context: Record<string, unknown>,
    type: MediaType,
  ): Promise<TitleSlugMatch | null> {
    return withDbError(
      operation,
      this.logger,
      async () => {
        const rows = await this.db
          .select(TITLE_SLUG_MATCH_FIELDS)
          .from(media)
          .where(and(eq(media.type, type), match, isNull(media.deletedAt)))
          .limit(1);
        const row = rows.at(0);
        return row ? { ...row, ingestionStatus: row.ingestionStatus as IngestionStatus } : null;
      },
      context,
    );
  }
}
