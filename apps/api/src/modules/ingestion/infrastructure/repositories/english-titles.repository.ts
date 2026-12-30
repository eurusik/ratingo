import { Inject, Injectable, Logger } from '@nestjs/common';

import { and, asc, eq, gt, isNull, sql } from 'drizzle-orm';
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
  type StoredEnglishTitle,
} from '@/modules/ingestion/domain/repositories/english-titles.repository.interface';
import { SOURCE_WRITES_PORT, type SourceWritesPort } from '@/modules/shared/contracts';

type TitleTransaction = Pick<PostgresJsDatabase<typeof schema>, 'update'>;

@Injectable()
export class EnglishTitlesRepository implements IEnglishTitlesRepository {
  private readonly logger = new Logger(EnglishTitlesRepository.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
    @Inject(SOURCE_WRITES_PORT)
    private readonly sourceWrites: SourceWritesPort,
  ) {}

  async findCandidates({ cursor, limit }: BackfillPage): Promise<EnglishTitleCandidate[]> {
    const conditions = [
      isNull(schema.mediaItems.deletedAt),
      isNull(schema.mediaItems.englishTitle),
      isNull(schema.mediaItems.englishTitleCheckedAt),
      hasNonLatinLetter(sql`${schema.mediaItems.originalTitle}`),
      sql`lower(btrim(${schema.mediaItems.originalTitle})) <> lower(btrim(${schema.mediaItems.title}))`,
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

  async findStoredEnglishTitle(
    type: MediaType,
    tmdbId: number,
  ): Promise<StoredEnglishTitle | null> {
    const rows = await withDbError('find stored English title', this.logger, () =>
      this.db
        .select({
          mediaItemId: schema.mediaItems.id,
          englishTitle: schema.mediaItems.englishTitle,
          originalTitle: schema.mediaItems.originalTitle,
          checkedAt: schema.mediaItems.englishTitleCheckedAt,
        })
        .from(schema.mediaItems)
        .where(
          and(
            eq(schema.mediaItems.type, type),
            eq(schema.mediaItems.tmdbId, tmdbId),
            isNull(schema.mediaItems.deletedAt),
          ),
        )
        .limit(1),
    );
    return rows.length > 0 ? rows[0] : null;
  }

  async saveEnglishTitle(
    { mediaItemId, type, tmdbId }: EnglishTitleCandidate,
    englishTitle: string | null,
    checkedAt: Date,
  ): Promise<void> {
    await withDbError('save English title', this.logger, () =>
      this.sourceWrites.writeTitle({ type, tmdbId, seasons: null }, async (tx) => {
        await (tx as TitleTransaction)
          .update(schema.mediaItems)
          .set({
            englishTitle: sql`COALESCE(${englishTitle}, ${schema.mediaItems.englishTitle})`,
            englishTitleCheckedAt: checkedAt,
          })
          .where(eq(schema.mediaItems.id, mediaItemId));
      }),
    );
  }
}
