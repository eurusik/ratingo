import { Inject, Injectable, Logger } from '@nestjs/common';

import { and, eq, sql } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { MediaType } from '@/common/enums/media-type.enum';
import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import {
  IMPORT_BATCH_STATUS,
  IMPORT_PENDING_STATUS,
} from '@/modules/user-media/domain/constants/import-pending.constants';
import { type ImportReview } from '@/modules/user-media/domain/entities/import-review';
import { USER_MEDIA_STATE } from '@/modules/user-media/domain/entities/user-media-state.entity';
import { type IImportReviewRepository } from '@/modules/user-media/domain/repositories/import-review.repository.interface';

import {
  type MissingTitleRow,
  type ShowWithoutProgressRow,
  toMissingTitle,
  toShowWithoutProgress,
} from '../mappers/import-review.mapper';

const missingTitleKey = (alias: 'p' | 'q') =>
  sql.raw(
    `lower(coalesce(${alias}.imdb_id, ${alias}.search_title, ${alias}.title, ${alias}.id::text)) || '|' || coalesce(${alias}.year::text, '')`,
  );

@Injectable()
export class DrizzleImportReviewRepository implements IImportReviewRepository {
  private readonly logger = new Logger(DrizzleImportReviewRepository.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: PostgresJsDatabase<typeof schema>,
  ) {}

  async findForUser(userId: string, limit: number): Promise<ImportReview> {
    return withDbError(
      'find import items to review',
      this.logger,
      async () => {
        const [missing, shows] = await Promise.all([
          this.db.execute<MissingTitleRow>(this.missingTitles(userId, limit)),
          this.db.execute<ShowWithoutProgressRow>(this.showsWithoutProgress(userId, limit)),
        ]);
        return {
          missingTitles: Array.from(missing, toMissingTitle),
          showsWithoutProgress: Array.from(shows, toShowWithoutProgress),
        };
      },
      { userId },
    );
  }

  async markReviewedWithDuplicates(
    userId: string,
    itemId: string,
    reviewedAt: Date,
  ): Promise<number> {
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
            AND p.status = q.status
            AND (
              p.id = q.id
              OR (q.status::text = ${IMPORT_PENDING_STATUS.DONE} AND p.media_item_id = q.media_item_id)
              OR (q.status::text = ${IMPORT_PENDING_STATUS.FAILED} AND ${missingTitleKey('p')} = ${missingTitleKey('q')})
            )
          RETURNING p.id
        `);
        return rows.length;
      },
      { itemId },
    );
  }

  async reopenFailedItem(itemId: string): Promise<boolean> {
    return withDbError(
      'reopen failed import item',
      this.logger,
      async () => {
        const result = await this.db
          .update(schema.importPendingItems)
          .set({
            status: IMPORT_PENDING_STATUS.RESOLVING,
            failureReason: null,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(schema.importPendingItems.id, itemId),
              eq(schema.importPendingItems.status, IMPORT_PENDING_STATUS.FAILED),
            ),
          )
          .returning({ id: schema.importPendingItems.id });
        return result.length > 0;
      },
      { itemId },
    );
  }

  private missingTitles(userId: string, limit: number) {
    return sql`
      SELECT * FROM (
        SELECT DISTINCT ON (${missingTitleKey('p')})
          p.id AS item_id, b.source, p.title, p.search_title, p.year,
          coalesce(p.type_hint, p.media_type) AS media_type, p.rating, p.state,
          coalesce(jsonb_array_length(p.episodes), 0)::int AS episode_count,
          p.created_at
        FROM ${schema.importPendingItems} p
        JOIN ${schema.importBatches} b ON b.id = p.batch_id
        WHERE b.user_id = ${userId}
          AND b.status::text <> ${IMPORT_BATCH_STATUS.CANCELLED}
          AND p.status::text = ${IMPORT_PENDING_STATUS.FAILED}
          AND p.reviewed_at IS NULL
        ORDER BY ${missingTitleKey('p')}, p.created_at DESC, p.id
      ) latest
      ORDER BY latest.created_at DESC, latest.item_id
      LIMIT ${limit}
    `;
  }

  private showsWithoutProgress(userId: string, limit: number) {
    return sql`
      SELECT * FROM (
        SELECT DISTINCT ON (mi.id)
          p.id AS item_id, mi.id AS media_item_id, mi.title, mi.slug, mi.poster_path,
          mi.release_date, ums.rating, p.created_at
        FROM ${schema.importPendingItems} p
        JOIN ${schema.importBatches} b ON b.id = p.batch_id
        JOIN ${schema.mediaItems} mi ON mi.id = p.media_item_id
        JOIN ${schema.shows} sh ON sh.media_item_id = mi.id
        JOIN ${schema.userMediaState} ums
          ON ums.user_id = b.user_id AND ums.media_item_id = mi.id
        WHERE b.user_id = ${userId}
          AND b.status::text <> ${IMPORT_BATCH_STATUS.CANCELLED}
          AND p.status::text = ${IMPORT_PENDING_STATUS.DONE}
          AND p.reviewed_at IS NULL
          AND coalesce(jsonb_array_length(p.episodes), 0) = 0
          AND mi.type = ${MediaType.SHOW}
          AND mi.deleted_at IS NULL
          AND ums.state::text = ${USER_MEDIA_STATE.COMPLETED}
          AND NOT EXISTS (
            SELECT 1
            FROM ${schema.userEpisodeProgress} uep
            JOIN ${schema.episodes} e ON e.id = uep.episode_id
            WHERE uep.user_id = b.user_id AND e.show_id = sh.id
          )
        ORDER BY mi.id, p.created_at DESC, p.id
      ) latest
      ORDER BY latest.created_at DESC, latest.item_id
      LIMIT ${limit}
    `;
  }
}
