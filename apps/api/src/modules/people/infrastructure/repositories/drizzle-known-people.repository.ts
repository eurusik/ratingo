import { Inject, Injectable, Logger } from '@nestjs/common';

import { and, eq, isNull } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { IngestionStatus } from '@/common/enums/ingestion-status.enum';
import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import { type KnownTitleMatch } from '@/modules/people/domain/entities/known-people';
import { type IKnownPeopleRepository } from '@/modules/people/domain/repositories/known-people.repository.interface';

import { KnownPeopleQuery } from '../queries/known-people.query';

const { mediaItems } = schema;

@Injectable()
export class DrizzleKnownPeopleRepository implements IKnownPeopleRepository {
  private readonly logger = new Logger(DrizzleKnownPeopleRepository.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
    private readonly knownPeople: KnownPeopleQuery,
  ) {}

  async isReadyTitle(mediaItemId: string): Promise<boolean> {
    const rows = await withDbError(
      'find ready title',
      this.logger,
      () =>
        this.db
          .select({ id: mediaItems.id })
          .from(mediaItems)
          .where(
            and(
              eq(mediaItems.id, mediaItemId),
              isNull(mediaItems.deletedAt),
              eq(mediaItems.ingestionStatus, IngestionStatus.READY),
            ),
          )
          .limit(1),
      { mediaItemId },
    );
    return rows.length > 0;
  }

  findMatches(userId: string, mediaItemId: string): Promise<KnownTitleMatch[]> {
    return this.knownPeople.execute(userId, mediaItemId);
  }
}
