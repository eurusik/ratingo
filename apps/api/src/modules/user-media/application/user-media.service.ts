import { BadRequestException, HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';

import { DEFAULT_PAGE_SIZE } from '@/common/constants';
import { ErrorCode } from '@/common/enums/error-code.enum';
import { MediaType } from '@/common/enums/media-type.enum';
import { AppException } from '@/common/exceptions/app.exception';
import { CardEnrichmentService } from '@/modules/shared/cards';
import { CARD_LIST_CONTEXT } from '@/modules/shared/cards';

import { MEDIA_LOOKUP_PORT } from '../domain/constants/import.constants';
import { USER_MEDIA_STATE_ERRORS } from '../domain/constants/user-media-state-errors.constants';
import { USER_MEDIA_STATE, type UserMediaState } from '../domain/entities/user-media-state.entity';
import { UserMediaRatingChangedEvent } from '../domain/events/user-media-rating-changed.event';
import { UserMediaRemovedEvent } from '../domain/events/user-media-removed.event';
import { UserMediaStateChangedEvent } from '../domain/events/user-media-state-changed.event';
import { isDisposableImpliedEntry, stateImpliedFor } from '../domain/policies/implied-entry.policy';
import type { IMediaLookupPort } from '../domain/ports/media-lookup.port';
import type { IRatingSyncPort } from '../domain/ports/rating-sync.port';
import {
  EPISODE_PROGRESS_REPOSITORY,
  type IEpisodeProgressRepository,
} from '../domain/repositories/episode-progress.repository.interface';
import {
  type IUserMediaStateRepository,
  type ListWithMediaOptions,
  USER_MEDIA_STATE_REPOSITORY,
  type UserMediaStats,
  type SetUserMediaStateInput,
  type UpsertUserMediaStateData,
} from '../domain/repositories/user-media-state.repository.interface';

/**
 * Application service for user media state use cases.
 */
@Injectable()
export class UserMediaService implements IRatingSyncPort {
  private readonly logger = new Logger(UserMediaService.name);

  constructor(
    @Inject(USER_MEDIA_STATE_REPOSITORY)
    private readonly repo: IUserMediaStateRepository,
    private readonly cards: CardEnrichmentService,
    private readonly eventEmitter: EventEmitter2,
    @Inject(MEDIA_LOOKUP_PORT)
    private readonly mediaLookup: IMediaLookupPort,
    @Inject(EPISODE_PROGRESS_REPOSITORY)
    private readonly episodeProgressRepo: IEpisodeProgressRepository,
  ) {}

  /**
   * Upserts state for a media item.
   *
   * Enforces a data invariant for progress:
   * - If `progress` is provided, the persisted state is always `watching`.
   * - If `progress` is provided with `completed` or `dropped`, the request is rejected.
   *
   * @param {SetUserMediaStateInput} data - Upsert payload
   * @param mediaType - Client-supplied hint only; the authoritative type is looked up
   *   server-side (see {@link resolveMediaType}).
   * @returns {Promise<UserMediaState | null>} Persisted state, or null if clearing a non-existent rating
   * @throws {BadRequestException} When `progress` is provided for `completed`/`dropped` states
   */
  async setState(
    data: SetUserMediaStateInput,
    mediaType?: MediaType,
  ): Promise<UserMediaState | null> {
    // Progress path: validate early (no DB read needed for rejection), then use
    // upsertWithGuard to keep the transaction pattern consistent.
    if (data.progress != null) {
      // We need the existing state to compute resolvedState and detect state changes.
      // This read is outside the transaction but progress conflicts are rejected
      // before writing, so a TOCTOU race here doesn't violate any invariant.
      const existing = await this.repo.findOne(data.userId, data.mediaItemId);
      const needsType = data.state === undefined && !existing;
      const resolvedState =
        data.state ??
        this.resolveDefaultState(
          existing,
          needsType ? await this.resolveMediaType(data.mediaItemId, mediaType) : mediaType,
        );

      if (
        resolvedState === USER_MEDIA_STATE.COMPLETED ||
        resolvedState === USER_MEDIA_STATE.DROPPED
      ) {
        throw new BadRequestException(USER_MEDIA_STATE_ERRORS.PROGRESS_NOT_ALLOWED);
      }

      const result = await this.repo.upsert({
        ...data,
        state: USER_MEDIA_STATE.WATCHING,
        stateImplied: stateImpliedFor(data, existing),
      });
      if (data.rating !== undefined) {
        await this.emitRatingChanged(data.userId, data.mediaItemId, data.rating ?? null);
      }
      if (USER_MEDIA_STATE.WATCHING !== existing?.state) {
        await this.emitStateChanged(
          data.userId,
          data.mediaItemId,
          USER_MEDIA_STATE.WATCHING,
          existing?.state ?? null,
        );
      }
      return result;
    }

    // For all non-progress paths we need to know the existing record to:
    //  - decide the default state (resolveDefaultState)
    //  - short-circuit the rating-null + no-state + no-existing case
    //  - emit the correct state-changed event
    // We read it outside the transaction and pass it into the guard below.
    // The guard re-reads the row under FOR UPDATE lock and enforces invariants
    // atomically — eliminating the TOCTOU window.
    const existing = await this.repo.findOne(data.userId, data.mediaItemId);

    if (data.rating === null && !data.state && !existing) {
      return null;
    }

    const clearsImpliedEntry =
      existing !== null && (await this.isImpliedEntryClearedByRating(data, existing));
    if (clearsImpliedEntry) {
      await this.deleteState(data.userId, data.mediaItemId);
      return null;
    }

    // The media type is derived server-side (never trusted from the request body) and
    // only looked up when it can influence the outcome: default state for a new row,
    // or the partial-rating drop guard.
    const needsType =
      (data.state === undefined && !existing) ||
      (data.state ?? existing?.state) === USER_MEDIA_STATE.DROPPED;
    const trustedMediaType = needsType
      ? await this.resolveMediaType(data.mediaItemId, mediaType)
      : mediaType;

    const resolvedState = data.state ?? this.resolveDefaultState(existing, trustedMediaType);

    // Issue #94: block dropping a show that the user rated mid-season.
    // "Mid-season" = there is partial episode progress (user started watching
    // but didn't finish). If `progress` is null, the user is not tracking
    // episodes — rating applies to the whole show and drop is allowed.
    // The check is state-agnostic: pause/caught_up preserve rating + progress,
    // so guarding only WATCHING would let the rule be bypassed via a detour.
    //
    // The guard runs inside a DB transaction with SELECT … FOR UPDATE, so no
    // concurrent request can change state between the read and the upsert.
    const droppedGuard = (locked: UserMediaState | null): void => {
      if (
        resolvedState === USER_MEDIA_STATE.DROPPED &&
        locked?.rating != null &&
        locked.progress != null &&
        trustedMediaType === MediaType.SHOW
      ) {
        throw new AppException(
          ErrorCode.CANNOT_DROP_PARTIAL_RATING,
          USER_MEDIA_STATE_ERRORS.CANNOT_DROP_PARTIAL_RATING,
          HttpStatus.BAD_REQUEST,
        );
      }
    };

    const upsertData: UpsertUserMediaStateData = {
      ...data,
      state: resolvedState,
      stateImplied: stateImpliedFor(data, existing),
    };
    // Moving to completed / dropped / planned ends active watching: explicitly clear
    // stale progress, otherwise the item lingers in /continue (progress IS NOT NULL).
    if (
      data.progress === undefined &&
      data.state !== undefined &&
      (data.state === USER_MEDIA_STATE.COMPLETED ||
        data.state === USER_MEDIA_STATE.DROPPED ||
        data.state === USER_MEDIA_STATE.PLANNED)
    ) {
      upsertData.progress = null;
    }
    const result = await this.repo.upsertWithGuard(upsertData, droppedGuard);

    if (data.rating !== undefined) {
      await this.emitRatingChanged(data.userId, data.mediaItemId, data.rating ?? null);
    }

    // Skip emitting state.changed when the user didn't explicitly choose a state
    // and this is a new record — the state was auto-resolved (e.g. rating-only create).
    const userChoseState = data.state !== undefined;
    if (resolvedState !== existing?.state && (userChoseState || existing !== null)) {
      await this.emitStateChanged(
        data.userId,
        data.mediaItemId,
        resolvedState,
        existing?.state ?? null,
      );
    }

    return result;
  }

  /**
   * Syncs a rating from an external aggregate (e.g. reviews).
   * Implements IRatingSyncPort.
   *
   * Bypasses setState() (no state-changed events — the source aggregate, reviews,
   * already has the correct rating) but DOES emit UserMediaRatingChangedEvent when the
   * rating actually changed, so community rating is recalculated.
   *
   * Loop safety: reviews' UserMediaRatingChangedListener only writes back when the
   * review's rating differs from the event's; here the review already holds this rating
   * (and null is ignored), so the listener is a no-op. Unchanged ratings emit nothing.
   *
   * @param mediaType - When provided, allows the correct default state
   *   to be chosen for first-time entries (`watching` for shows,
   *   `completed` for movies).
   */
  async syncRating(
    userId: string,
    mediaItemId: string,
    rating: number | null,
    mediaType?: MediaType,
  ): Promise<void> {
    const existing = await this.repo.findOne(userId, mediaItemId);

    if (!existing && rating === null) {
      return;
    }

    const resolvedState = existing
      ? existing.state
      : this.resolveDefaultState(null, await this.resolveMediaType(mediaItemId, mediaType));

    await this.repo.upsert({
      userId,
      mediaItemId,
      rating,
      state: resolvedState,
      stateImplied: stateImpliedFor({}, existing),
    });

    if ((existing?.rating ?? null) !== rating) {
      await this.emitRatingChanged(userId, mediaItemId, rating);
    }
  }

  /**
   * Gets state for a single media item.
   *
   * @param {string} userId - User identifier
   * @param {string} mediaItemId - Media item identifier
   * @returns {Promise<UserMediaState | null>} State or null
   */
  async getState(userId: string, mediaItemId: string): Promise<UserMediaState | null> {
    return this.repo.findOne(userId, mediaItemId);
  }

  /**
   * Deletes user media state.
   *
   * @param {string} userId - User identifier
   * @param {string} mediaItemId - Media item identifier
   * @returns {Promise<UserMediaState | null>} The deleted state, or null if there was none
   */
  async deleteState(userId: string, mediaItemId: string): Promise<UserMediaState | null> {
    const existing = await this.repo.findOne(userId, mediaItemId);
    await this.repo.delete(userId, mediaItemId);
    this.logger.log(`Deleted user_media_state for user=${userId}, media=${mediaItemId}`);

    // A deleted rated row removes a rating from the community aggregate.
    if (existing?.rating != null) {
      await this.emitRatingChanged(userId, mediaItemId, null);
    }
    return existing;
  }

  async removeFromLibrary(userId: string, mediaItemId: string): Promise<void> {
    await this.episodeProgressRepo.deleteAllForMedia(userId, mediaItemId);
    const removed = await this.deleteState(userId, mediaItemId);
    if (removed) await this.emitRemoved(userId, mediaItemId);
  }

  /**
   * Gets state with media summary.
   *
   * @param {string} userId - User identifier
   * @param {string} mediaItemId - Media item identifier
   * @returns {Promise<
   *   | (UserMediaState & {
   *       mediaSummary: {
   *         id: string;
   *         type: MediaType;
   *         title: string;
   *         slug: string;
   *         poster: ImageDto | null;
   *         releaseDate?: Date | null;
   *       };
   *     })
   *   | null
   * >} State with media summary or null
   */
  async getStateWithMedia(userId: string, mediaItemId: string) {
    const item = await this.repo.findOneWithMedia(userId, mediaItemId);
    if (!item) return null;
    return this.cards.enrichUserMedia([item])[0];
  }

  /**
   * Lists states for user.
   *
   * @param {string} userId - User identifier
   * @param {number} limit - Page size
   * @param {number} offset - Offset
   * @returns {Promise<UserMediaState[]>} States
   */
  async list(userId: string, limit = DEFAULT_PAGE_SIZE, offset = 0): Promise<UserMediaState[]> {
    return this.repo.listByUser(userId, limit, offset);
  }

  /**
   * Lists states with media summary.
   *
   * @param {string} userId - User identifier
   * @param {number} limit - Page size
   * @param {number} offset - Offset
   * @param {ListWithMediaOptions} options - List options
   * @returns {Promise<
   *   Array<
   *     UserMediaState & {
   *       mediaSummary: {
   *         id: string;
   *         type: MediaType;
   *         title: string;
   *         slug: string;
   *         poster: ImageDto | null;
   *         releaseDate?: Date | null;
   *       };
   *     }
   *   >
   * >} List of states with media summary
   */
  async listWithMedia(
    userId: string,
    limit = DEFAULT_PAGE_SIZE,
    offset = 0,
    options?: ListWithMediaOptions,
  ) {
    const items = await this.repo.listWithMedia(userId, limit, offset, options);
    return this.cards.enrichUserMedia(items, { context: CARD_LIST_CONTEXT.USER_LIBRARY });
  }

  /**
   * Lists "Continue" items for the current user.
   *
   * Semantics: `progress IS NOT NULL`.
   * The returned items are enriched with card metadata using `CONTINUE_LIST` context.
   *
   * @param {string} userId - User identifier
   * @param {number} limit - Page size
   * @param {number} offset - Offset
   * @returns {Promise<any[]>} Continue items with media summary
   */
  async listContinueWithMedia(userId: string, limit = DEFAULT_PAGE_SIZE, offset = 0) {
    const items = await this.repo.listContinueWithMedia(userId, limit, offset);
    return this.cards.enrichUserMedia(items, { context: CARD_LIST_CONTEXT.CONTINUE_LIST });
  }

  /**
   * Counts "Continue" items for the current user.
   *
   * Semantics: `progress IS NOT NULL`.
   *
   * @param {string} userId - User identifier
   * @returns {Promise<number>} Total continue items
   */
  async countContinueWithMedia(userId: string): Promise<number> {
    return this.repo.countContinueWithMedia(userId);
  }

  /**
   * Counts list items using the same filters as listWithMedia.
   *
   * @param {string} userId - User identifier
   * @param {ListWithMediaOptions} options - List options
   * @returns {Promise<number>} Total items
   */
  async countWithMedia(userId: string, options?: ListWithMediaOptions): Promise<number> {
    return this.repo.countWithMedia(userId, options);
  }

  /**
   * Lists activity items with media summary.
   *
   * @param {string} userId - User identifier
   * @param {number} limit - Page size
   * @param {number} offset - Offset
   * @returns {Promise<any[]>} Activity list items
   */
  async listActivityWithMedia(
    userId: string,
    limit = DEFAULT_PAGE_SIZE,
    offset = 0,
    type?: MediaType,
  ) {
    const items = await this.repo.listActivityWithMedia(userId, limit, offset, type);
    return this.cards.enrichUserMedia(items);
  }

  /**
   * Counts activity items.
   *
   * @param {string} userId - User identifier
   * @param {MediaType} type - Optional media type filter
   * @returns {Promise<number>} Total activity items
   */
  async countActivityWithMedia(userId: string, type?: MediaType): Promise<number> {
    return this.repo.countActivityWithMedia(userId, type);
  }

  /**
   * Finds states for multiple media IDs.
   *
   * @param {string} userId - User identifier
   * @param {string[]} mediaItemIds - Media item identifiers
   * @returns {Promise<UserMediaState[]>} States
   */
  async findMany(userId: string, mediaItemIds: string[]): Promise<UserMediaState[]> {
    return this.repo.findManyByMediaIds(userId, mediaItemIds);
  }

  /**
   * Aggregated stats for user profile.
   *
   * @param {string} userId - User identifier
   * @returns {Promise<UserMediaStats>} Aggregated stats
   */
  async getStats(userId: string): Promise<UserMediaStats> {
    return this.repo.getStats(userId);
  }

  /**
   * Pauses a media item.
   *
   * Can only pause items that are currently being watched (have progress).
   *
   * @param {string} userId - User identifier
   * @param {string} mediaItemId - Media item identifier
   * @returns {Promise<UserMediaState>} Updated state
   * @throws {BadRequestException} When item has no progress or is not in watching state
   */
  async pauseMedia(userId: string, mediaItemId: string): Promise<UserMediaState> {
    const updated = await this.repo.updateStateIfIn(
      userId,
      mediaItemId,
      [USER_MEDIA_STATE.WATCHING, USER_MEDIA_STATE.CAUGHT_UP],
      USER_MEDIA_STATE.PAUSED,
    );

    if (!updated) {
      const existing = await this.repo.findOne(userId, mediaItemId);
      if (!existing) {
        throw new BadRequestException(USER_MEDIA_STATE_ERRORS.CANNOT_PAUSE_NO_STATE);
      }
      throw new BadRequestException(USER_MEDIA_STATE_ERRORS.CANNOT_PAUSE_INVALID_STATE);
    }

    await this.emitStateChanged(userId, mediaItemId, USER_MEDIA_STATE.PAUSED, updated.previous);

    return updated.current;
  }

  /**
   * Resumes a paused media item.
   *
   * @param {string} userId - User identifier
   * @param {string} mediaItemId - Media item identifier
   * @returns {Promise<UserMediaState>} Updated state
   * @throws {BadRequestException} When item is not paused
   */
  async resumeMedia(userId: string, mediaItemId: string): Promise<UserMediaState> {
    // TODO(issue-#94 follow-up): for an ended show with 100% watched episodes,
    // resume returns WATCHING even though COMPLETED would be semantically correct.
    // Self-corrects on the next mark-watched call via syncStateAfterWatch.
    // Proper fix requires injecting ShowStatusPort + episode progress lookup.
    const updated = await this.repo.updateStateIfIn(
      userId,
      mediaItemId,
      [USER_MEDIA_STATE.PAUSED],
      USER_MEDIA_STATE.WATCHING,
    );

    if (!updated) {
      const existing = await this.repo.findOne(userId, mediaItemId);
      if (!existing) {
        throw new BadRequestException(USER_MEDIA_STATE_ERRORS.CANNOT_RESUME_NO_STATE);
      }
      throw new BadRequestException(USER_MEDIA_STATE_ERRORS.CANNOT_RESUME_NOT_PAUSED);
    }

    await this.emitStateChanged(
      userId,
      mediaItemId,
      USER_MEDIA_STATE.WATCHING,
      USER_MEDIA_STATE.PAUSED,
    );

    return updated.current;
  }

  /**
   * Lists paused items with media summary.
   *
   * @param {string} userId - User identifier
   * @param {number} limit - Page size
   * @param {number} offset - Offset
   * @returns {Promise<Array>} Paused items with media summary
   */
  async listPausedWithMedia(userId: string, limit = DEFAULT_PAGE_SIZE, offset = 0) {
    const items = await this.repo.listWithMedia(userId, limit, offset, {
      states: [USER_MEDIA_STATE.PAUSED],
    });
    return this.cards.enrichUserMedia(items, { context: CARD_LIST_CONTEXT.USER_LIBRARY });
  }

  /**
   * Counts paused items.
   *
   * @param {string} userId - User identifier
   * @returns {Promise<number>} Total paused items
   */
  async countPausedWithMedia(userId: string): Promise<number> {
    return this.repo.countWithMedia(userId, { states: [USER_MEDIA_STATE.PAUSED] });
  }

  /**
   * Resolves the media type server-side. The client-supplied hint is used only as a
   * fallback when the lookup finds nothing (the subsequent write would fail on the FK anyway).
   */
  private async resolveMediaType(
    mediaItemId: string,
    hint?: MediaType,
  ): Promise<MediaType | undefined> {
    const type = await this.mediaLookup.findTypeById(mediaItemId);
    if (type === MediaType.SHOW || type === MediaType.MOVIE) return type;
    return hint;
  }

  private async isImpliedEntryClearedByRating(
    data: SetUserMediaStateInput,
    existing: UserMediaState,
  ): Promise<boolean> {
    if (!this.isRatingOnlyClear(data) || !existing.stateImplied) return false;
    const watchedEpisodes = await this.episodeProgressRepo.countWatchedForMedia(
      data.userId,
      data.mediaItemId,
    );
    return isDisposableImpliedEntry({ ...existing, rating: null }, watchedEpisodes);
  }

  private isRatingOnlyClear(data: SetUserMediaStateInput): boolean {
    return (
      data.rating === null &&
      data.state === undefined &&
      data.progress === undefined &&
      data.notes === undefined
    );
  }

  private resolveDefaultState(
    existing: UserMediaState | null,
    mediaType?: MediaType,
  ): UserMediaState['state'] {
    return (
      existing?.state ??
      (mediaType === MediaType.SHOW ? USER_MEDIA_STATE.WATCHING : USER_MEDIA_STATE.COMPLETED)
    );
  }

  private async emitStateChanged(
    userId: string,
    mediaItemId: string,
    newState: string,
    previousState: string | null,
  ): Promise<void> {
    try {
      await this.eventEmitter.emitAsync(
        UserMediaStateChangedEvent.eventName,
        new UserMediaStateChangedEvent(userId, mediaItemId, newState, previousState),
      );
    } catch (error) {
      this.logger.warn(
        `Failed to emit state changed event: user=${userId}, media=${mediaItemId}`,
        error instanceof Error ? error.message : error,
      );
    }
  }

  private async emitRemoved(userId: string, mediaItemId: string): Promise<void> {
    try {
      await this.eventEmitter.emitAsync(
        UserMediaRemovedEvent.eventName,
        new UserMediaRemovedEvent(userId, mediaItemId),
      );
    } catch (error) {
      this.logger.warn(
        `Failed to emit removed event: user=${userId}, media=${mediaItemId}`,
        error instanceof Error ? error.message : error,
      );
    }
  }

  private async emitRatingChanged(
    userId: string,
    mediaItemId: string,
    rating: number | null,
  ): Promise<void> {
    try {
      await this.eventEmitter.emitAsync(
        UserMediaRatingChangedEvent.eventName,
        new UserMediaRatingChangedEvent(userId, mediaItemId, rating),
      );
    } catch (error) {
      this.logger.warn(
        `Failed to emit rating changed event: user=${userId}, media=${mediaItemId}`,
        error instanceof Error ? error.message : error,
      );
    }
  }
}
