import {
  type ImportPendingFailure,
  type ImportPendingItemStatus,
} from '../constants/import-pending.constants';
import {
  type ImportedEpisode,
  type ImportState,
  type YearSource,
} from '../constants/import.constants';
import { type ImportBatch } from '../entities/import-batch';
import { type ImportPendingItem } from '../entities/import-pending-item';

export interface CreateBatchInput {
  userId: string;
  source: string;
  totalItems: number;
  overwriteExisting?: boolean;
}

export interface CreatePendingItemInput {
  batchId: string;
  imdbId?: string | null;
  tmdbId?: number | null;
  title?: string | null;
  rating?: number | null;
  state: ImportState;
  searchTitle?: string | null;
  year?: number | null;
  typeHint?: 'movie' | 'show' | null;
  yearSource?: YearSource | null;
  notes?: string | null;
  episodes?: ImportedEpisode[] | null;
  status?: ImportPendingItemStatus;
  failureReason?: ImportPendingFailure | null;
}

export interface UpdatePendingItemInput {
  status: ImportPendingItemStatus;
  resolvedTmdbId?: number | null;
  mediaType?: 'movie' | 'show' | null;
  failureReason?: ImportPendingFailure | null;
  mediaItemId?: string | null;
  alreadyExisted?: boolean;
}

export interface PendingMediaLink {
  item: ImportPendingItem;
  mediaItemId: string;
}

export interface LinkableItemsQuery {
  ingestingBefore: Date;
  staleLinkingBefore: Date;
  limit: number;
}

export interface IImportPendingRepository {
  /** Creates a new import batch record. */
  createBatch(input: CreateBatchInput): Promise<ImportBatch>;

  /** Bulk-inserts pending items for a batch. */
  createPendingItems(items: CreatePendingItemInput[]): Promise<void>;

  /**
   * Atomically creates a batch and its pending items in a single transaction.
   * Prevents partial state where a batch exists without items (or vice versa).
   */
  createBatchWithItems(
    batch: CreateBatchInput,
    items: Omit<CreatePendingItemInput, 'batchId'>[],
  ): Promise<ImportBatch>;

  /** Finds a single batch by ID. Returns null if not found. */
  findBatchById(batchId: string): Promise<ImportBatch | null>;

  /** Finds a user's batches: every running one first, then the most recent finished ones. */
  findRecentBatchesByUser(userId: string, limit?: number): Promise<ImportBatch[]>;

  /** Finds all pending items in a batch with the given status. */
  findPendingByBatchAndStatus(
    batchId: string,
    status: ImportPendingItemStatus,
  ): Promise<ImportPendingItem[]>;

  /** Finds a single pending item by ID. Returns null if not found. */
  findById(itemId: string): Promise<ImportPendingItem | null>;

  /**
   * Finds pending items waiting to be linked for a specific resolved TMDB ID and media type.
   * Used by LinkPendingImportsService once the media is ready (media.synced or the readiness check).
   */
  findItemsByResolvedTmdb(
    resolvedTmdbId: number,
    mediaType: string,
    status: ImportPendingItemStatus,
  ): Promise<ImportPendingItem[]>;

  findLinkableWithReadyMedia(query: LinkableItemsQuery): Promise<PendingMediaLink[]>;

  claimForLinking(itemId: string, staleLinkingBefore: Date): Promise<boolean>;

  failIngestingUpdatedBefore(before: Date, limit: number): Promise<string[]>;

  /** Updates the status and optional fields of a single pending item. */
  updateItemStatus(itemId: string, update: UpdatePendingItemInput): Promise<void>;

  /**
   * Updates a pending item's status only if it has not been cancelled.
   * Returns true if the update was applied, false if the item was already cancelled.
   */
  updateItemStatusIfNotCancelled(itemId: string, update: UpdatePendingItemInput): Promise<boolean>;

  transitionItemStatus(
    itemId: string,
    from: ImportPendingItemStatus,
    update: UpdatePendingItemInput,
  ): Promise<boolean>;

  /**
   * Cancels all non-terminal items in a batch and marks the batch as cancelled.
   * Items already in DONE or FAILED state, or being LINKED right now, are left unchanged.
   */
  cancelBatch(batchId: string): Promise<void>;

  /**
   * Atomic batch counter update.
   *
   * Executes a single UPDATE statement with subqueries to:
   * 1. Recount done/failed items from import_pending_items
   * 2. Transition batch status to 'completed' when no items remain in non-terminal states
   *
   * This avoids TOCTOU race conditions when multiple items complete concurrently.
   */
  updateBatchCountersAtomic(batchId: string): Promise<ImportBatch | null>;
}
