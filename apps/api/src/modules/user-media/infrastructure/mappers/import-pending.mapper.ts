import type * as schema from '@/database/schema';
import {
  type ImportBatchStatus,
  type ImportPendingItemStatus,
} from '@/modules/user-media/domain/constants/import-pending.constants';
import {
  type ImportedEpisode,
  type ImportState,
  type YearSource,
} from '@/modules/user-media/domain/constants/import.constants';
import { type ImportBatch } from '@/modules/user-media/domain/entities/import-batch';
import { type ImportPendingItem } from '@/modules/user-media/domain/entities/import-pending-item';
import {
  type CreatePendingItemInput,
  type UpdatePendingItemInput,
} from '@/modules/user-media/domain/repositories/import-pending.repository.interface';

export function toPendingItemUpdateValues(update: UpdatePendingItemInput): Record<string, unknown> {
  const setValues: Record<string, unknown> = {
    status: update.status,
    updatedAt: new Date(),
  };

  if (update.resolvedTmdbId !== undefined) setValues.resolvedTmdbId = update.resolvedTmdbId;
  if (update.mediaType !== undefined) setValues.mediaType = update.mediaType;
  if (update.failureReason !== undefined) setValues.failureReason = update.failureReason;
  if (update.mediaItemId !== undefined) setValues.mediaItemId = update.mediaItemId;
  if (update.alreadyExisted !== undefined) setValues.alreadyExisted = update.alreadyExisted;

  return setValues;
}

export function toImportBatch(row: typeof schema.importBatches.$inferSelect): ImportBatch {
  return {
    id: row.id,
    userId: row.userId,
    source: row.source,
    totalItems: row.totalItems,
    completedCount: row.completedCount,
    failedCount: row.failedCount,
    existingCount: row.existingCount,
    overwriteExisting: row.overwriteExisting,
    status: row.status as ImportBatchStatus,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function toImportPendingItem(
  row: typeof schema.importPendingItems.$inferSelect,
): ImportPendingItem {
  return {
    id: row.id,
    batchId: row.batchId,
    imdbId: row.imdbId,
    tmdbId: row.tmdbId,
    resolvedTmdbId: row.resolvedTmdbId,
    mediaType: row.mediaType as 'movie' | 'show' | null,
    title: row.title,
    searchTitle: row.searchTitle,
    year: row.year,
    typeHint: row.typeHint as 'movie' | 'show' | null,
    yearSource: row.yearSource as YearSource | null,
    rating: row.rating,
    state: row.state as ImportState,
    notes: row.notes,
    episodes: row.episodes as ImportedEpisode[] | null,
    status: row.status as ImportPendingItemStatus,
    failureReason: row.failureReason as ImportPendingItem['failureReason'],
    mediaItemId: row.mediaItemId,
    reviewedAt: row.reviewedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function toPendingItemValues(
  item: CreatePendingItemInput,
): typeof schema.importPendingItems.$inferInsert {
  return {
    batchId: item.batchId,
    imdbId: item.imdbId ?? null,
    tmdbId: item.tmdbId ?? null,
    title: item.title ?? null,
    searchTitle: item.searchTitle ?? null,
    year: item.year ?? null,
    typeHint: item.typeHint ?? null,
    yearSource: item.yearSource ?? null,
    notes: item.notes ?? null,
    episodes: item.episodes ?? null,
    rating: item.rating ?? null,
    state: item.state,
    ...(item.status ? { status: item.status } : {}),
    failureReason: item.failureReason ?? null,
  };
}
