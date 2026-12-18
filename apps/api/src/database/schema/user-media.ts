import { sql } from 'drizzle-orm';
import {
  boolean,
  jsonb,
  pgTable,
  text,
  integer,
  timestamp,
  index,
  pgEnum,
  uuid,
} from 'drizzle-orm/pg-core';

import { users } from './users';

// ============================================================
// IMPORT BATCHES & PENDING ITEMS
// ============================================================

export const importBatchStatusEnum = pgEnum('import_batch_status', [
  'processing',
  'completed',
  'cancelled',
]);

export const importPendingStatusEnum = pgEnum('import_pending_status', [
  'pending',
  'resolving',
  'ingesting',
  'linking',
  'done',
  'failed',
  'cancelled',
]);

/**
 * Tracks a batch of not-found import items submitted for background auto-ingestion.
 * Created when a CSV import contains items not present in the Ratingo catalog.
 */
export const importBatches = pgTable(
  'import_batches',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** Import source identifier (e.g. 'kinobaza'). */
    source: text('source').notNull(),
    totalItems: integer('total_items').notNull(),
    completedCount: integer('completed_count').notNull().default(0),
    failedCount: integer('failed_count').notNull().default(0),
    existingCount: integer('existing_count').notNull().default(0),
    overwriteExisting: boolean('overwrite_existing').notNull().default(false),
    status: importBatchStatusEnum('status').notNull().default('processing'),
    reviewNotifiedAt: timestamp('review_notified_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    // Supports findRecentBatchesByUser: WHERE userId = ? ORDER BY status = 'processing' DESC, createdAt DESC
    userStatusCreatedAtIdx: index('import_batches_user_status_created_at_idx').on(
      t.userId,
      t.status,
      t.createdAt,
    ),
    unsettledIdx: index('import_batches_unsettled_idx')
      .on(t.userId)
      .where(sql`${t.reviewNotifiedAt} IS NULL AND ${t.status} = 'completed'`),
  }),
);

export const importReviewHintDismissals = pgTable('import_review_hint_dismissals', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  dismissedAt: timestamp('dismissed_at', { withTimezone: true }).notNull(),
});

/**
 * Individual items within an import batch awaiting TMDB resolution and catalog ingestion.
 * Each item tracks its own lifecycle from pending → resolving → ingesting → done/failed.
 */
export const importPendingItems = pgTable(
  'import_pending_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    batchId: uuid('batch_id')
      .notNull()
      .references(() => importBatches.id, { onDelete: 'cascade' }),
    imdbId: text('imdb_id'),
    tmdbId: integer('tmdb_id'),
    resolvedTmdbId: integer('resolved_tmdb_id'),
    mediaType: text('media_type'),
    title: text('title'),
    searchTitle: text('search_title'),
    year: integer('year'),
    typeHint: text('type_hint'),
    yearSource: text('year_source'),
    alreadyExisted: boolean('already_existed'),
    notes: text('notes'),
    episodes: jsonb('episodes'),
    /** Rating on internal 1-100 scale. */
    rating: integer('rating'),
    /** User's intended watch state from the import source ('completed' | 'planned'). */
    state: text('state').notNull(),
    status: importPendingStatusEnum('status').notNull().default('pending'),
    failureReason: text('failure_reason'),
    /** Catalog media_item UUID once the item has been ingested and linked. */
    mediaItemId: uuid('media_item_id'),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('idx_pending_batch_status').on(t.batchId, t.status),
    index('idx_pending_resolved_tmdb').on(t.resolvedTmdbId, t.mediaType, t.status),
    index('idx_pending_link_sweep')
      .on(t.updatedAt)
      .where(sql`${t.status} in ('ingesting', 'linking')`),
  ],
);
