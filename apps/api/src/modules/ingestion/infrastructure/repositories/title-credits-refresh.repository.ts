import { Inject, Injectable, Logger } from '@nestjs/common';

import { and, asc, eq, exists, isNull, not, sql } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { IngestionStatus } from '@/common/enums/ingestion-status.enum';
import { firstOrUndefined } from '@/common/utils/array.utils';
import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import {
  type ITitleCreditsRefreshRepository,
  type TitleCreditsRefreshTarget,
} from '@/modules/ingestion/domain/repositories/title-credits-refresh.repository.interface';

const { mediaItemCredits, mediaItems } = schema;

@Injectable()
export class TitleCreditsRefreshRepository implements ITitleCreditsRefreshRepository {
  private readonly logger = new Logger(TitleCreditsRefreshRepository.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  async findTarget(mediaItemId: string): Promise<TitleCreditsRefreshTarget | null> {
    const rows = await withDbError(
      'find title credits refresh target',
      this.logger,
      () =>
        this.db
          .select({
            mediaItemId: mediaItems.id,
            tmdbId: mediaItems.tmdbId,
            type: mediaItems.type,
            fullCreditsStored: sql<boolean>`exists (${this.storedCreditsOfTitle()})`,
          })
          .from(mediaItems)
          .where(and(eq(mediaItems.id, mediaItemId), this.isReadyTitle()))
          .limit(1),
      { mediaItemId },
    );
    return firstOrUndefined(rows) ?? null;
  }

  async findTitlesWithoutCredits(): Promise<string[]> {
    const rows = await withDbError('find titles without credits', this.logger, () =>
      this.db
        .select({ id: mediaItems.id })
        .from(mediaItems)
        .where(and(this.isReadyTitle(), not(exists(this.storedCreditsOfTitle()))))
        .orderBy(
          sql`${mediaItems.trendingRank} asc nulls last`,
          sql`${mediaItems.popularity} desc nulls last`,
          asc(mediaItems.id),
        ),
    );
    return rows.map((row) => row.id);
  }

  private isReadyTitle() {
    return and(eq(mediaItems.ingestionStatus, IngestionStatus.READY), isNull(mediaItems.deletedAt));
  }

  private storedCreditsOfTitle() {
    return this.db
      .select({ one: sql`1` })
      .from(mediaItemCredits)
      .where(eq(mediaItemCredits.mediaItemId, mediaItems.id));
  }
}
