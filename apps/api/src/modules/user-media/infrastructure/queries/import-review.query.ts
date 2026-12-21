import { Inject, Injectable, Logger } from '@nestjs/common';

import { type SQL, sql } from 'drizzle-orm';
import { type PostgresJsDatabase } from 'drizzle-orm/postgres-js';

import { MediaType } from '@/common/enums/media-type.enum';
import { firstOrUndefined } from '@/common/utils/array.utils';
import { withDbError } from '@/common/utils/db-error.utils';
import { DATABASE_CONNECTION } from '@/database/database.module';
import * as schema from '@/database/schema';
import {
  IMPORT_BATCH_STATUS,
  IMPORT_PENDING_STATUS,
} from '@/modules/user-media/domain/constants/import-pending.constants';
import { type ImportLeftovers } from '@/modules/user-media/domain/entities/import-leftovers';
import {
  type ImportReview,
  type ImportReviewSummary,
} from '@/modules/user-media/domain/entities/import-review';
import { USER_MEDIA_STATE } from '@/modules/user-media/domain/entities/user-media-state.entity';

import {
  type ImportLeftoversRow,
  type ImportReviewSummaryRow,
  type MissingTitleRow,
  type ShowWithoutProgressRow,
  toImportLeftovers,
  toImportReviewSummary,
  toMissingTitle,
  toShowWithoutProgress,
} from '../mappers/import-review.mapper';

export function missingTitleKey(alias: 'p' | 'q'): SQL {
  return sql.raw(
    `lower(coalesce(${alias}.imdb_id, ${alias}.search_title, ${alias}.title, ${alias}.id::text)) || '|' || coalesce(${alias}.year::text, '')`,
  );
}

function ofUser(userId: string): SQL {
  return sql`b.user_id = ${userId}`;
}

function ofBatches(batchIds: readonly string[]): SQL {
  return sql`b.id IN (${sql.join(
    batchIds.map((id) => sql`${id}`),
    sql`, `,
  )})`;
}

function missingTitleItems(scope: SQL): SQL {
  return sql`
    FROM ${schema.importPendingItems} p
    JOIN ${schema.importBatches} b ON b.id = p.batch_id
    WHERE ${scope}
      AND b.status::text <> ${IMPORT_BATCH_STATUS.CANCELLED}
      AND p.status::text = ${IMPORT_PENDING_STATUS.FAILED}
      AND p.reviewed_at IS NULL
  `;
}

function showWithoutProgressItems(scope: SQL): SQL {
  return sql`
    FROM ${schema.importPendingItems} p
    JOIN ${schema.importBatches} b ON b.id = p.batch_id
    JOIN ${schema.mediaItems} mi ON mi.id = p.media_item_id
    JOIN ${schema.shows} sh ON sh.media_item_id = mi.id
    JOIN ${schema.userMediaState} ums
      ON ums.user_id = b.user_id AND ums.media_item_id = mi.id
    WHERE ${scope}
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
  `;
}

@Injectable()
export class ImportReviewQuery {
  private readonly logger = new Logger(ImportReviewQuery.name);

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

  async findSummary(userId: string): Promise<ImportReviewSummary> {
    return withDbError(
      'count import items to review',
      this.logger,
      async () => {
        const rows = await this.db.execute<ImportReviewSummaryRow>(this.summary(userId));
        return toImportReviewSummary(firstOrUndefined(Array.from(rows)));
      },
      { userId },
    );
  }

  async findLeftovers(batchIds: readonly string[]): Promise<ImportLeftovers | null> {
    if (batchIds.length === 0) return null;
    return withDbError(
      'find what finished imports left to review',
      this.logger,
      async () => {
        const rows = await this.db.execute<ImportLeftoversRow>(this.leftovers(batchIds));
        const row = firstOrUndefined(Array.from(rows));
        return row ? toImportLeftovers(row) : null;
      },
      { batches: batchIds.length },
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
        ${missingTitleItems(ofUser(userId))}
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
        ${showWithoutProgressItems(ofUser(userId))}
        ORDER BY mi.id, p.created_at DESC, p.id
      ) latest
      ORDER BY latest.created_at DESC, latest.item_id
      LIMIT ${limit}
    `;
  }

  private summary(userId: string) {
    const scope = ofUser(userId);
    return sql`
      SELECT
        (SELECT count(DISTINCT ${missingTitleKey('p')}) ${missingTitleItems(scope)})::int AS missing_titles,
        (SELECT count(DISTINCT mi.id) ${showWithoutProgressItems(scope)})::int AS shows_without_progress,
        EXISTS (
          SELECT 1 FROM ${schema.importReviewHintDismissals} d WHERE d.user_id = ${userId}
        ) AS hint_dismissed
    `;
  }

  private leftovers(batchIds: readonly string[]) {
    const scope = ofBatches(batchIds);
    return sql`
      WITH leftover AS (
        SELECT 'missing' AS kind, ${missingTitleKey('p')} AS item_key, b.source
        ${missingTitleItems(scope)}
        UNION ALL
        SELECT 'show' AS kind, mi.id::text AS item_key, b.source
        ${showWithoutProgressItems(scope)}
      )
      SELECT
        count(DISTINCT item_key) FILTER (WHERE kind = 'missing')::int AS missing_titles,
        count(DISTINCT item_key) FILTER (WHERE kind = 'show')::int AS shows_without_progress,
        CASE WHEN count(DISTINCT source) = 1 THEN min(source) END AS source
      FROM leftover
    `;
  }
}
