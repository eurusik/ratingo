import { Inject, Injectable, Logger } from '@nestjs/common';

import { and, eq, isNull } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { IngestionStatus } from '@/common/enums/ingestion-status.enum';
import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import type { TitleIdentity } from '@/modules/fixes/domain/entities/title-identity.entity';
import type { ITitleRepository } from '@/modules/fixes/domain/repositories/title.repository.interface';

@Injectable()
export class DrizzleTitleRepository implements ITitleRepository {
  private readonly logger = new Logger(DrizzleTitleRepository.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  async findReady(mediaItemId: string): Promise<TitleIdentity | null> {
    const rows = await withDbError(
      'find a title to refresh',
      this.logger,
      () =>
        this.db
          .select({ type: schema.mediaItems.type, tmdbId: schema.mediaItems.tmdbId })
          .from(schema.mediaItems)
          .where(
            and(
              eq(schema.mediaItems.id, mediaItemId),
              eq(schema.mediaItems.ingestionStatus, IngestionStatus.READY),
              isNull(schema.mediaItems.deletedAt),
            ),
          ),
      { mediaItemId },
    );
    return rows.at(0) ?? null;
  }
}
