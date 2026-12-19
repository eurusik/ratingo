import { Inject, Injectable, Logger } from '@nestjs/common';

import { and, asc, eq, gt, isNotNull, isNull, sql } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { type MediaType } from '@/common/enums/media-type.enum';
import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import { hasNonLatinLetter } from '@/database/script-conditions';
import { type BackfillPage } from '@/modules/ingestion/domain/repositories/backfill-page.interface';
import {
  type EnglishTitleCandidate,
  type IEnglishTitlesRepository,
} from '@/modules/ingestion/domain/repositories/english-titles.repository.interface';

@Injectable()
export class EnglishTitlesRepository implements IEnglishTitlesRepository {
  private readonly logger = new Logger(EnglishTitlesRepository.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  async findCandidates({ cursor, limit }: BackfillPage): Promise<EnglishTitleCandidate[]> {
    const conditions = [
      isNull(schema.mediaItems.deletedAt),
      isNull(schema.mediaItems.englishTitle),
      isNull(schema.mediaItems.englishTitleCheckedAt),
      hasNonLatinLetter(sql`${schema.mediaItems.originalTitle}`),
    ];
    if (cursor) conditions.push(gt(schema.mediaItems.id, cursor));

    const rows = await withDbError('find English title candidates', this.logger, () =>
      this.db
        .select({
          mediaItemId: schema.mediaItems.id,
          tmdbId: schema.mediaItems.tmdbId,
          type: schema.mediaItems.type,
        })
        .from(schema.mediaItems)
        .where(and(...conditions))
        .orderBy(asc(schema.mediaItems.id))
        .limit(limit),
    );
    return rows.map((row) => ({ ...row, type: row.type as MediaType }));
  }

  async hasEnglishTitle(type: MediaType, tmdbId: number): Promise<boolean> {
    const rows = await withDbError('find stored English title', this.logger, () =>
      this.db
        .select({ id: schema.mediaItems.id })
        .from(schema.mediaItems)
        .where(
          and(
            eq(schema.mediaItems.type, type),
            eq(schema.mediaItems.tmdbId, tmdbId),
            isNotNull(schema.mediaItems.englishTitle),
          ),
        )
        .limit(1),
    );
    return rows.length > 0;
  }

  async saveEnglishTitle(
    mediaItemId: string,
    englishTitle: string | null,
    checkedAt: Date,
  ): Promise<void> {
    await withDbError('save English title', this.logger, () =>
      this.db
        .update(schema.mediaItems)
        .set({
          englishTitle: sql`COALESCE(${englishTitle}, ${schema.mediaItems.englishTitle})`,
          englishTitleCheckedAt: checkedAt,
        })
        .where(eq(schema.mediaItems.id, mediaItemId)),
    );
  }
}
