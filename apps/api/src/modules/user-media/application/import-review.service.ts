import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';

import { ErrorCode } from '@/common/enums/error-code.enum';
import { AppException, NotFoundException } from '@/common/exceptions';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';

import {
  IMPORT_PENDING_FAILURE,
  IMPORT_PENDING_REPOSITORY,
  IMPORT_PENDING_STATUS,
} from '../domain/constants/import-pending.constants';
import { IMPORT_REVIEW_LIMITS } from '../domain/constants/import-review.constants';
import { type ImportPendingItem } from '../domain/entities/import-pending-item';
import { type ImportReview, type ImportTitleCandidate } from '../domain/entities/import-review';
import { type CatalogMediaRef } from '../domain/entities/ready-media';
import { type ITmdbResolverPort, TMDB_RESOLVER } from '../domain/ports/tmdb-resolver.port';
import { type IImportPendingRepository } from '../domain/repositories/import-pending.repository.interface';
import {
  IMPORT_REVIEW_REPOSITORY,
  type IImportReviewRepository,
} from '../domain/repositories/import-review.repository.interface';

import { EpisodeProgressService } from './episode-progress.service';
import { ResolveImportItemPipeline } from './pipelines/resolve-import-item.pipeline';

export interface ShowsWatchedOutcome {
  shows: number;
  episodes: number;
}

@Injectable()
export class ImportReviewService {
  private readonly logger = new Logger(ImportReviewService.name);

  constructor(
    @Inject(IMPORT_REVIEW_REPOSITORY)
    private readonly reviewRepo: IImportReviewRepository,
    @Inject(IMPORT_PENDING_REPOSITORY)
    private readonly pendingRepo: IImportPendingRepository,
    @Inject(TMDB_RESOLVER)
    private readonly tmdbResolver: ITmdbResolverPort,
    private readonly resolveImportItem: ResolveImportItemPipeline,
    private readonly episodeProgress: EpisodeProgressService,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
  ) {}

  getReview(userId: string): Promise<ImportReview> {
    return this.reviewRepo.findForUser(userId, IMPORT_REVIEW_LIMITS.LIST);
  }

  async findCandidates(
    userId: string,
    itemId: string,
    query?: string,
  ): Promise<ImportTitleCandidate[]> {
    const item = await this.ownedItem(userId, itemId);
    const typed = query?.trim();
    const title = typed || item.searchTitle || item.title;
    if (!title) return [];
    return this.tmdbResolver.searchCandidates({
      title,
      type: typed ? null : (item.typeHint ?? item.mediaType),
      limit: IMPORT_REVIEW_LIMITS.CANDIDATES,
    });
  }

  async match(userId: string, itemId: string, media: CatalogMediaRef): Promise<void> {
    const item = await this.ownedItem(userId, itemId);
    if (item.status !== IMPORT_PENDING_STATUS.FAILED || item.reviewedAt)
      throw this.alreadyReviewed(itemId);
    if (!(await this.tmdbResolver.checkExists(media.tmdbId, media.type))) {
      throw new NotFoundException(ErrorCode.MEDIA_NOT_FOUND, 'Title not found in TMDB', {
        tmdbId: media.tmdbId,
        type: media.type,
      });
    }
    if (!(await this.reviewRepo.reopenFailedItem(itemId))) throw this.alreadyReviewed(itemId);

    try {
      await this.resolveImportItem.ingestResolved(itemId, media);
    } catch (error) {
      await this.pendingRepo.transitionItemStatus(itemId, IMPORT_PENDING_STATUS.RESOLVING, {
        status: IMPORT_PENDING_STATUS.FAILED,
        failureReason: IMPORT_PENDING_FAILURE.INGEST_FAILED,
      });
      throw error;
    }

    await this.reviewRepo.markReviewedWithDuplicates(userId, itemId, this.clock.now());
    await this.pendingRepo.updateBatchCountersAtomic(item.batchId);
    this.logger.log({
      message: 'import.review.matched',
      itemId,
      tmdbId: media.tmdbId,
      mediaType: media.type,
    });
  }

  async dismiss(userId: string, itemId: string): Promise<void> {
    await this.ownedItem(userId, itemId);
    const reviewed = await this.reviewRepo.markReviewedWithDuplicates(
      userId,
      itemId,
      this.clock.now(),
    );
    this.logger.log({ message: 'import.review.dismissed', itemId, reviewed });
  }

  async markShowsWatched(userId: string, itemIds: readonly string[]): Promise<ShowsWatchedOutcome> {
    const outcome: ShowsWatchedOutcome = { shows: 0, episodes: 0 };
    for (const itemId of new Set(itemIds)) {
      const item = await this.ownedItem(userId, itemId);
      if (!this.isShowWithoutProgress(item)) continue;
      outcome.episodes += await this.episodeProgress.markAllAiredWatched(userId, item.mediaItemId!);
      await this.reviewRepo.markReviewedWithDuplicates(userId, itemId, this.clock.now());
      outcome.shows += 1;
    }
    this.logger.log({ message: 'import.review.shows_watched', ...outcome });
    return outcome;
  }

  private isShowWithoutProgress(item: ImportPendingItem): boolean {
    return (
      item.status === IMPORT_PENDING_STATUS.DONE &&
      item.mediaType === 'show' &&
      item.mediaItemId !== null &&
      item.reviewedAt === null
    );
  }

  private async ownedItem(userId: string, itemId: string): Promise<ImportPendingItem> {
    const item = await this.pendingRepo.findById(itemId);
    const batch = item ? await this.pendingRepo.findBatchById(item.batchId) : null;
    if (!item || batch?.userId !== userId) {
      throw new NotFoundException(ErrorCode.RESOURCE_NOT_FOUND, 'Import item not found', {
        itemId,
      });
    }
    return item;
  }

  private alreadyReviewed(itemId: string): AppException {
    return new AppException(
      ErrorCode.RESOURCE_CONFLICT,
      'Import item is already reviewed',
      HttpStatus.CONFLICT,
      { itemId },
    );
  }
}
