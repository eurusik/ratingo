import { Inject, Injectable, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';

import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';
import { SavedItemsService } from '@/modules/user-actions/public';
import { ACTION_CONTEXT } from '@/modules/user-actions/public';
import { SAVED_ITEM_LIST } from '@/modules/user-actions/public';

import { MEDIA_LOOKUP_PORT } from '../domain/constants/import.constants';
import {
  canBeReviewed,
  type ExternalMediaEntry,
  type ImportCommand,
  type ImportOutcome,
  mergeDuplicateEntries,
} from '../domain/entities/external-media-entry';
import { USER_MEDIA_STATE } from '../domain/entities/user-media-state.entity';
import { type IMediaLookupPort } from '../domain/ports/media-lookup.port';
import {
  type BulkImportResult,
  type IUserMediaStateRepository,
  USER_MEDIA_STATE_REPOSITORY,
} from '../domain/repositories/user-media-state.repository.interface';

import { announceImportedRatings } from './announce-imported-ratings';
import { EpisodeProgressService } from './episode-progress.service';
import { ImportPendingService } from './import-pending.service';
import { importedViewingTime } from './imported-viewing-time';

/**
 * Application service for bulk-importing external media ratings and watchlists.
 *
 * Matching strategy:
 *  1. Batch lookup by IMDB ID (globally unique, unambiguous).
 *     Duplicate IMDB IDs in the input are deduplicated (last entry wins).
 *  2. For still-unmatched entries: batch lookup by TMDB ID (unique per type).
 *     - 1 match  → use it.
 *     - 2 matches → take first and log a warning (movie vs show ambiguity).
 *  3. Remaining unmatched entries are reported as notFound.
 *     Not-found items with an IMDB or TMDB ID are submitted for background
 *     auto-ingestion via ImportPendingService.
 *
 * No per-item events are emitted: one UserMediaRatingsImportedEvent covers all imported ratings.
 */
@Injectable()
export class ImportMediaService {
  private readonly logger = new Logger(ImportMediaService.name);

  constructor(
    @Inject(MEDIA_LOOKUP_PORT)
    private readonly mediaLookup: IMediaLookupPort,
    @Inject(USER_MEDIA_STATE_REPOSITORY)
    private readonly repo: IUserMediaStateRepository,
    private readonly importPendingService: ImportPendingService,
    private readonly savedItemsService: SavedItemsService,
    private readonly episodeProgress: EpisodeProgressService,
    private readonly eventEmitter: EventEmitter2,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
  ) {}

  async import(command: ImportCommand): Promise<ImportOutcome> {
    const start = Date.now();
    this.logger.log(
      `Starting import: userId=${command.userId} source=${command.source} items=${command.items.length} overwrite=${command.overwriteExisting}`,
    );

    const { matched, notFound } = await this.resolveMediaIds(command.items);

    // Deduplicate by resolved mediaItemId (last entry wins): different external entries
    // (e.g. IMDB-only vs TMDB-only rows) can resolve to the same catalog item, and a
    // multi-row INSERT … ON CONFLICT DO UPDATE cannot affect the same row twice.
    const byMediaItemId = new Map<string, { entry: ExternalMediaEntry; mediaItemId: string }>();
    for (const [entry, mediaItemId] of matched.entries()) {
      const earlier = byMediaItemId.get(mediaItemId)?.entry;
      byMediaItemId.set(mediaItemId, {
        entry: earlier ? mergeDuplicateEntries(earlier, entry) : entry,
        mediaItemId,
      });
    }
    const toImport = Array.from(byMediaItemId.values());

    const now = this.clock.now();
    const dbItems = toImport.map(({ entry, mediaItemId }) => ({
      mediaItemId,
      state: entry.state,
      rating: entry.rating ?? null,
      notes: entry.notes ?? null,
      watchedAt: importedViewingTime(entry.episodes, now),
    }));

    let dbImported = 0;
    let dbSkipped = 0;
    let plannedMediaItemIds = new Set<string>();

    if (dbItems.length > 0) {
      const result = await this.saveStates(command, dbItems);
      dbImported = result.imported;
      dbSkipped = result.skipped;
      plannedMediaItemIds = new Set(result.plannedMediaItemIds);
    }

    // Save planned (watchlist) items to for_later — non-critical, per-item isolation.
    // Only items whose persisted state is planned: entries skipped because a state
    // already exists (e.g. completed) must not be pushed onto the for_later list.
    const plannedItems = toImport.filter(
      ({ entry, mediaItemId }) =>
        entry.state === USER_MEDIA_STATE.PLANNED && plannedMediaItemIds.has(mediaItemId),
    );
    const SAVE_CONCURRENCY = 50;
    for (let i = 0; i < plannedItems.length; i += SAVE_CONCURRENCY) {
      const chunk = plannedItems.slice(i, i + SAVE_CONCURRENCY);
      await Promise.allSettled(
        chunk.map(({ mediaItemId }) =>
          this.savedItemsService
            .saveItem({
              userId: command.userId,
              mediaItemId,
              list: SAVED_ITEM_LIST.FOR_LATER,
              context: ACTION_CONTEXT.IMPORT,
            })
            .catch((error: unknown) => {
              this.logger.warn(
                `Non-critical: failed to save planned item to for_later: userId=${command.userId} mediaItemId=${mediaItemId}: ${(error as Error).message}`,
              );
            }),
        ),
      );
    }

    await this.markImportedEpisodes(command.userId, toImport);

    // Queue background auto-ingestion for not-found items that have an identifier
    let pendingBatch: ImportOutcome['pendingBatch'];
    let queuedCount = 0;
    const pendingItems = notFound.filter(canBeReviewed);
    if (pendingItems.length > 0) {
      try {
        const batches = await this.importPendingService.createPendingBatches(
          command.userId,
          command.source,
          pendingItems,
          command.overwriteExisting,
        );
        const totalItems = batches.reduce((sum, b) => sum + b.totalItems, 0);
        if (batches.length > 0) {
          pendingBatch = { batchId: batches[0].id, batchIds: batches.map((b) => b.id), totalItems };
          queuedCount = totalItems;
        }
      } catch (error) {
        // Non-critical: log but don't fail the import
        this.logger.error(
          `Failed to create pending batch for userId=${command.userId}: ${(error as Error).message}`,
          (error as Error).stack,
        );
      }
    }

    const queued = new Set(pendingItems.slice(0, queuedCount));
    const unresolved = notFound.filter((entry) => !queued.has(entry));

    const durationMs = Date.now() - start;
    this.logger.log(
      `Import complete: imported=${dbImported} skipped=${dbSkipped} notFound=${unresolved.length} pending=${queued.size} durationMs=${durationMs}`,
    );

    return {
      imported: dbImported,
      skipped: dbSkipped,
      notFound: unresolved.length,
      durationMs,
      details: {
        imported: toImport.map(({ entry, mediaItemId }) => ({
          title: entry.title,
          mediaItemId,
          state: entry.state,
          rating: entry.rating ?? null,
        })),
        skipped: [],
        notFound: unresolved.map((entry) => ({
          title: entry.title,
          imdbId: entry.imdbId,
          tmdbId: entry.tmdbId,
        })),
      },
      ...(pendingBatch && { pendingBatch }),
    };
  }

  private async saveStates(
    { userId, overwriteExisting }: ImportCommand,
    items: Parameters<IUserMediaStateRepository['bulkImport']>[1],
  ): Promise<BulkImportResult> {
    try {
      return await this.repo.bulkImport(userId, items, overwriteExisting);
    } finally {
      await announceImportedRatings(this.eventEmitter, items);
    }
  }

  private async markImportedEpisodes(
    userId: string,
    toImport: ReadonlyArray<{ entry: ExternalMediaEntry; mediaItemId: string }>,
  ): Promise<void> {
    for (const { entry, mediaItemId } of toImport) {
      if (!entry.episodes?.length) continue;
      try {
        await this.episodeProgress.markImportedEpisodes(userId, mediaItemId, entry.episodes);
      } catch (error) {
        this.logger.error({
          message: 'import.episodes_mark_failed',
          userId,
          mediaItemId,
          error_message: (error as Error).message,
        });
      }
    }
  }

  private async resolveMediaIds(items: ExternalMediaEntry[]): Promise<{
    matched: Map<ExternalMediaEntry, string>;
    notFound: ExternalMediaEntry[];
  }> {
    const matched = new Map<ExternalMediaEntry, string>();

    // Deduplicate by IMDB ID — last CSV row with this IMDB ID wins
    const deduplicatedByImdb = new Map<string, ExternalMediaEntry>();
    for (const item of items) {
      if (item.imdbId) deduplicatedByImdb.set(item.imdbId, item);
    }

    const needsTmdbPass: ExternalMediaEntry[] = [];

    const imdbIds = [...deduplicatedByImdb.keys()];
    if (imdbIds.length === 0) {
      // No IMDB IDs at all → everything goes to TMDB pass
      needsTmdbPass.push(...items);
    } else {
      const imdbResults = await this.mediaLookup.findManyByImdbIds(imdbIds);
      const imdbToMediaId = new Map(imdbResults.map((r) => [r.imdbId, r.id]));

      // Filter items so only the last occurrence of each IMDB ID proceeds.
      // Items without an imdbId pass through unchanged.
      const deduplicatedItems = items.filter(
        (item) => !item.imdbId || deduplicatedByImdb.get(item.imdbId) === item,
      );
      this.classifyByImdb(deduplicatedItems, imdbToMediaId, matched, needsTmdbPass);
    }

    const hasTmdb = needsTmdbPass.filter((item) => item.tmdbId != null);
    const hasNothing = needsTmdbPass.filter((item) => item.tmdbId == null);

    if (hasTmdb.length === 0) {
      return { matched, notFound: hasNothing };
    }

    const tmdbIds = [...new Set(hasTmdb.map((item) => item.tmdbId!))];
    const tmdbResults = await this.mediaLookup.findManyByTmdbIds(tmdbIds);

    // Group by tmdbId — TMDB IDs are unique per type, so at most 2 results per ID
    const tmdbToMediaItems = new Map<number, Array<{ id: string; type: string }>>();
    for (const r of tmdbResults) {
      const bucket = tmdbToMediaItems.get(r.tmdbId) ?? [];
      bucket.push({ id: r.id, type: r.type });
      tmdbToMediaItems.set(r.tmdbId, bucket);
    }

    const notFoundAfterTmdb: ExternalMediaEntry[] = [];
    for (const item of hasTmdb) {
      const candidates = tmdbToMediaItems.get(item.tmdbId!) ?? [];
      this.resolveTmdbCandidates(item, candidates, matched, notFoundAfterTmdb);
    }

    return {
      matched,
      notFound: [...hasNothing, ...notFoundAfterTmdb],
    };
  }

  private classifyByImdb(
    items: ExternalMediaEntry[],
    imdbToMediaId: Map<string, string>,
    matched: Map<ExternalMediaEntry, string>,
    needsTmdbPass: ExternalMediaEntry[],
  ): void {
    for (const item of items) {
      if (!item.imdbId) {
        needsTmdbPass.push(item);
        continue;
      }
      const mediaItemId = imdbToMediaId.get(item.imdbId);
      if (mediaItemId) {
        matched.set(item, mediaItemId);
      } else {
        needsTmdbPass.push(item);
      }
    }
  }

  private resolveTmdbCandidates(
    item: ExternalMediaEntry,
    candidates: Array<{ id: string; type: string }>,
    matched: Map<ExternalMediaEntry, string>,
    notFound: ExternalMediaEntry[],
  ): void {
    if (candidates.length === 0) {
      notFound.push(item);
      return;
    }

    if (candidates.length === 1) {
      matched.set(item, candidates[0].id);
      return;
    }

    // Two candidates (movie + show with same TMDB ID).
    // Take the first match and warn — the caller would need entry.type to resolve cleanly.
    this.logger.warn(
      `Ambiguous TMDB ID ${item.tmdbId} matched ${candidates.length} catalog items ` +
        `(${candidates.map((c) => c.type).join(', ')}) — using first match. ` +
        `Title: ${item.title ?? 'unknown'}`,
    );
    matched.set(item, candidates[0].id);
  }
}
