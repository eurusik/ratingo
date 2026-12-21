import { Inject, Injectable, Logger } from '@nestjs/common';

import { and, eq, inArray, ne, sql } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import {
  IMPORT_BATCH_STATUS,
  IMPORT_PENDING_STATUS,
} from '@/modules/user-media/domain/constants/import-pending.constants';
import { type ImportPendingItem } from '@/modules/user-media/domain/entities/import-pending-item';
import {
  type ImportReview,
  type ImportReviewSummary,
} from '@/modules/user-media/domain/entities/import-review';
import { type IImportReviewRepository } from '@/modules/user-media/domain/repositories/import-review.repository.interface';

import { toImportPendingItem } from '../mappers/import-pending.mapper';
import { ImportReviewQuery, missingTitleKey } from '../queries/import-review.query';

@Injectable()
export class DrizzleImportReviewRepository implements IImportReviewRepository {
  private readonly logger = new Logger(DrizzleImportReviewRepository.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
    private readonly reviewQuery: ImportReviewQuery,
  ) {}

  findForUser(userId: string, limit: number): Promise<ImportReview> {
    return this.reviewQuery.findForUser(userId, limit);
  }

  findSummary(userId: string): Promise<ImportReviewSummary> {
    return this.reviewQuery.findSummary(userId);
  }

  async dismissHint(userId: string, dismissedAt: Date): Promise<void> {
    await withDbError(
      'dismiss the import review hint',
      this.logger,
      async () => {
        await this.db
          .insert(schema.importReviewHintDismissals)
          .values({ userId, dismissedAt })
          .onConflictDoNothing();
      },
      { userId },
    );
  }

  async findOwnedItems(userId: string, itemIds: readonly string[]): Promise<ImportPendingItem[]> {
    if (itemIds.length === 0) return [];
    return withDbError(
      'find import items of a user',
      this.logger,
      async () => {
        const rows = await this.db
          .select({ item: schema.importPendingItems })
          .from(schema.importPendingItems)
          .innerJoin(
            schema.importBatches,
            eq(schema.importBatches.id, schema.importPendingItems.batchId),
          )
          .where(
            and(
              inArray(schema.importPendingItems.id, [...itemIds]),
              eq(schema.importBatches.userId, userId),
              ne(schema.importBatches.status, IMPORT_BATCH_STATUS.CANCELLED),
            ),
          );
        return rows.map((row) => toImportPendingItem(row.item));
      },
      { userId, count: itemIds.length },
    );
  }

  async markReviewedWithDuplicates(
    userId: string,
    itemId: string,
    reviewedAt: Date,
  ): Promise<string[]> {
    const at = reviewedAt.toISOString();
    return withDbError(
      'mark import item and its duplicates reviewed',
      this.logger,
      async () => {
        const rows = await this.db.execute<{ id: string }>(sql`
          UPDATE ${schema.importPendingItems} p
          SET reviewed_at = ${at}::timestamptz, updated_at = ${at}::timestamptz
          FROM ${schema.importBatches} b, ${schema.importPendingItems} q
          WHERE b.id = p.batch_id
            AND b.user_id = ${userId}
            AND q.id = ${itemId}
            AND p.reviewed_at IS NULL
            AND (
              p.id = q.id
              OR (p.status::text = ${IMPORT_PENDING_STATUS.FAILED} AND ${missingTitleKey('p')} = ${missingTitleKey('q')})
              OR (p.status::text = ${IMPORT_PENDING_STATUS.DONE} AND p.media_item_id = q.media_item_id)
            )
          RETURNING p.id
        `);
        return Array.from(rows, (row) => row.id);
      },
      { itemId },
    );
  }

  async clearReviewed(itemIds: readonly string[]): Promise<void> {
    if (itemIds.length === 0) return;
    return withDbError(
      'clear import items reviewed mark',
      this.logger,
      async () => {
        await this.db
          .update(schema.importPendingItems)
          .set({ reviewedAt: null })
          .where(inArray(schema.importPendingItems.id, [...itemIds]));
      },
      { count: itemIds.length },
    );
  }
}
