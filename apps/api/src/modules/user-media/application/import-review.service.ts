import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';

import { ErrorCode } from '@/common/enums/error-code.enum';
import { AppException, NotFoundException } from '@/common/exceptions';
import { firstOrUndefined } from '@/common/utils/array.utils';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';

import { IMPORT_PENDING_STATUS } from '../domain/constants/import-pending.constants';
import { IMPORT_REVIEW_LIMITS } from '../domain/constants/import-review.constants';
import { type ImportPendingItem } from '../domain/entities/import-pending-item';
import {
  type ImportReview,
  type ImportReviewSummary,
  type ImportTitleCandidate,
} from '../domain/entities/import-review';
import { type CatalogMediaRef } from '../domain/entities/ready-media';
import { yearMatchesFirst } from '../domain/policies/candidate-order.policy';
import { type ITmdbResolverPort, TMDB_RESOLVER } from '../domain/ports/tmdb-resolver.port';
import {
  IMPORT_REVIEW_REPOSITORY,
  type IImportReviewRepository,
} from '../domain/repositories/import-review.repository.interface';

import { EpisodeProgressService } from './episode-progress.service';
import { ImportCompletionService } from './import-completion.service';
import { ResolveImportItemPipeline } from './pipelines/resolve-import-item.pipeline';

type ShowWithoutProgress = ImportPendingItem & { mediaItemId: string };

function isMissingTitle(item: ImportPendingItem): boolean {
  return item.status === IMPORT_PENDING_STATUS.FAILED && item.reviewedAt === null;
}

function isShowWithoutProgress(item: ImportPendingItem): item is ShowWithoutProgress {
  return (
    item.status === IMPORT_PENDING_STATUS.DONE &&
    item.mediaType === 'show' &&
    item.mediaItemId !== null &&
    item.reviewedAt === null
  );
}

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
    @Inject(TMDB_RESOLVER)
    private readonly tmdbResolver: ITmdbResolverPort,
    private readonly resolveImportItem: ResolveImportItemPipeline,
    private readonly episodeProgress: EpisodeProgressService,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
    private readonly importCompletion: ImportCompletionService,
  ) {}

  getReview(userId: string): Promise<ImportReview> {
    return this.reviewRepo.findForUser(userId, IMPORT_REVIEW_LIMITS.LIST);
  }

  getSummary(userId: string): Promise<ImportReviewSummary> {
    return this.reviewRepo.findSummary(userId);
  }

  async dismissHint(userId: string): Promise<void> {
    await this.reviewRepo.dismissHint(userId, this.clock.now());
    this.logger.log({ message: 'import.review.hint_dismissed', userId });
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
    const candidates = await this.tmdbResolver.searchCandidates({
      title,
      type: typed ? null : (item.typeHint ?? item.mediaType),
      limit: IMPORT_REVIEW_LIMITS.CANDIDATES,
    });
    return yearMatchesFirst(candidates, item.year);
  }

  async match(userId: string, itemId: string, media: CatalogMediaRef): Promise<void> {
    const item = await this.ownedItem(userId, itemId);
    if (!isMissingTitle(item)) throw this.notReviewable(itemId);
    if (!(await this.tmdbResolver.checkExists(media.tmdbId, media.type))) {
      throw new NotFoundException(ErrorCode.MEDIA_NOT_FOUND, 'Title not found in TMDB', {
        tmdbId: media.tmdbId,
        type: media.type,
      });
    }
    const claimed = await this.reviewRepo.markReviewedWithDuplicates(
      userId,
      itemId,
      this.clock.now(),
    );
    if (!claimed.includes(itemId)) throw this.notReviewable(itemId);

    try {
      await this.resolveImportItem.ingestResolved(itemId, media);
    } catch (error) {
      await this.reviewRepo.clearReviewed(claimed);
      throw error;
    }

    await this.importCompletion.refreshBatchAndSettle(item.batchId);
    this.logger.log({
      message: 'import.review.matched',
      itemId,
      duplicates: claimed.length - 1,
      tmdbId: media.tmdbId,
      mediaType: media.type,
    });
  }

  async dismiss(userId: string, itemId: string): Promise<void> {
    const item = await this.ownedItem(userId, itemId);
    if (!isMissingTitle(item) && !isShowWithoutProgress(item)) throw this.notReviewable(itemId);
    const reviewed = await this.reviewRepo.markReviewedWithDuplicates(
      userId,
      itemId,
      this.clock.now(),
    );
    this.logger.log({ message: 'import.review.dismissed', itemId, reviewed: reviewed.length });
  }

  async markShowsWatched(userId: string, itemIds: readonly string[]): Promise<ShowsWatchedOutcome> {
    const uniqueIds = [...new Set(itemIds)];
    const items = await this.reviewRepo.findOwnedItems(userId, uniqueIds);
    if (items.length !== uniqueIds.length) {
      throw new NotFoundException(ErrorCode.RESOURCE_NOT_FOUND, 'Import item not found');
    }
    const shows = items.filter(isShowWithoutProgress);
    const outcome: ShowsWatchedOutcome = { shows: 0, episodes: 0 };
    for (const show of shows) {
      outcome.episodes += await this.episodeProgress.markAllAiredWatched(userId, show.mediaItemId);
      await this.reviewRepo.markReviewedWithDuplicates(userId, show.id, this.clock.now());
      outcome.shows += 1;
    }
    this.logger.log({
      message: 'import.review.shows_watched',
      ...outcome,
      skipped: items.length - shows.length,
    });
    return outcome;
  }

  private async ownedItem(userId: string, itemId: string): Promise<ImportPendingItem> {
    const item = firstOrUndefined(await this.reviewRepo.findOwnedItems(userId, [itemId]));
    if (!item) {
      throw new NotFoundException(ErrorCode.RESOURCE_NOT_FOUND, 'Import item not found', {
        itemId,
      });
    }
    return item;
  }

  private notReviewable(itemId: string): AppException {
    return new AppException(
      ErrorCode.RESOURCE_CONFLICT,
      'Import item is not waiting for review',
      HttpStatus.CONFLICT,
      { itemId },
    );
  }
}
