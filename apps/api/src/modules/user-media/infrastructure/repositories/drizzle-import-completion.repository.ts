import { Inject, Injectable, Logger } from '@nestjs/common';

import { type SQL, and, eq, gte, inArray, isNull, lt, notExists, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import { IMPORT_BATCH_STATUS } from '@/modules/user-media/domain/constants/import-pending.constants';
import { type ImportLeftovers } from '@/modules/user-media/domain/entities/import-leftovers';
import {
  type ClaimFinishedBatchesInput,
  type IImportCompletionRepository,
} from '@/modules/user-media/domain/repositories/import-completion.repository.interface';

import { ImportReviewQuery } from '../queries/import-review.query';

const runningBatch = alias(schema.importBatches, 'running_batch');

@Injectable()
export class DrizzleImportCompletionRepository implements IImportCompletionRepository {
  private readonly logger = new Logger(DrizzleImportCompletionRepository.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
    private readonly reviewQuery: ImportReviewQuery,
  ) {}

  async claimFinishedBatches({
    userId,
    activeSince,
    claimedAt,
    finishedBefore,
  }: ClaimFinishedBatchesInput): Promise<string[]> {
    return withDbError(
      'claim finished import batches',
      this.logger,
      async () => {
        const rows = await this.db
          .update(schema.importBatches)
          .set({ reviewNotifiedAt: claimedAt })
          .where(
            and(
              eq(schema.importBatches.userId, userId),
              this.finishedAndUnclaimed(),
              finishedBefore && lt(schema.importBatches.updatedAt, finishedBefore),
              this.noRunningBatch(activeSince),
            ),
          )
          .returning({ id: schema.importBatches.id });
        return rows.map((row) => row.id);
      },
      { userId },
    );
  }

  async releaseClaim(batchIds: readonly string[]): Promise<void> {
    if (batchIds.length === 0) return;
    await withDbError(
      'release claim on finished import batches',
      this.logger,
      async () => {
        await this.db
          .update(schema.importBatches)
          .set({ reviewNotifiedAt: null })
          .where(inArray(schema.importBatches.id, [...batchIds]));
      },
      { batches: batchIds.length },
    );
  }

  findLeftovers(batchIds: readonly string[]): Promise<ImportLeftovers | null> {
    return this.reviewQuery.findLeftovers(batchIds);
  }

  async findUsersWithFinishedBatches(
    activeSince: Date,
    finishedBefore: Date,
    limit: number,
  ): Promise<string[]> {
    return withDbError(
      'find users with finished import batches',
      this.logger,
      async () => {
        const rows = await this.db
          .select({ userId: schema.importBatches.userId })
          .from(schema.importBatches)
          .where(
            and(
              this.finishedAndUnclaimed(),
              lt(schema.importBatches.updatedAt, finishedBefore),
              this.noRunningBatch(activeSince),
            ),
          )
          .groupBy(schema.importBatches.userId)
          .orderBy(sql`random()`)
          .limit(limit);
        return rows.map((row) => row.userId);
      },
      { limit },
    );
  }

  private finishedAndUnclaimed(): SQL | undefined {
    return and(
      eq(schema.importBatches.status, IMPORT_BATCH_STATUS.COMPLETED),
      isNull(schema.importBatches.reviewNotifiedAt),
    );
  }

  private noRunningBatch(activeSince: Date): SQL {
    return notExists(
      this.db
        .select({ id: runningBatch.id })
        .from(runningBatch)
        .where(
          and(
            eq(runningBatch.userId, schema.importBatches.userId),
            eq(runningBatch.status, IMPORT_BATCH_STATUS.PROCESSING),
            gte(runningBatch.updatedAt, activeSince),
          ),
        ),
    );
  }
}
