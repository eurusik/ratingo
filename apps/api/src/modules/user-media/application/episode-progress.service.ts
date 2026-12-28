import {
  BadRequestException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';

import { ErrorCode } from '@/common/enums/error-code.enum';
import { AppException } from '@/common/exceptions/app.exception';
import { CLOCK_PORT, type IClockPort } from '@/modules/shared/clock';
import { SavedItemsService } from '@/modules/user-actions/public';
import { SubscriptionsService } from '@/modules/user-actions/public';
import { SAVED_ITEM_LIST } from '@/modules/user-actions/public';

import {
  EPISODE_PROGRESS_ERRORS,
  UNSAVE_CONTEXT,
  type UnsaveContext,
} from '../domain/constants/episode-progress.constants';
import { type ImportedEpisode } from '../domain/constants/import.constants';
import { importedEpisodeKey } from '../domain/entities/external-media-entry';
import { type RewatchProgress } from '../domain/entities/rewatch.entity';
import { USER_MEDIA_STATE, type UserMediaState } from '../domain/entities/user-media-state.entity';
import { hasEpisodeAired } from '../domain/policies/episode-airing.policy';
import { isDisposableImpliedEntry } from '../domain/policies/implied-entry.policy';
import { importedWatchTimeMs } from '../domain/policies/imported-watch-time.policy';
import { seasonsDuringRewatch } from '../domain/policies/rewatch.policy';
import { SHOW_STATUS_PORT, type IShowStatusPort } from '../domain/ports/show-status.port';
import {
  EPISODE_PROGRESS_REPOSITORY,
  type IEpisodeProgressRepository,
  type EpisodeMediaInfo,
  type NumberedEpisode,
  type SeasonProgressInfo,
} from '../domain/repositories/episode-progress.repository.interface';

import { parsedTimeMs } from './imported-viewing-time';
import { RewatchesService } from './rewatches.service';
import { UserMediaService } from './user-media.service';

interface WatchSyncOptions {
  autoSubscribe: boolean;
}

interface BatchWatchOptions extends WatchSyncOptions {
  isFirstWatch?: boolean;
  watchedAt?: ReadonlyMap<string, Date>;
}

interface ShowProgress {
  seasons: SeasonProgressInfo[];
  rewatch: Omit<RewatchProgress, 'episodes'> | null;
}

const MARK_ALL_CHUNK = 1000;
const DATES_NOT_KNOWN: ReadonlyMap<string, Date> = new Map();

const PLAN_LISTS = [SAVED_ITEM_LIST.FOR_LATER, SAVED_ITEM_LIST.CONSIDERING] as const;

@Injectable()
export class EpisodeProgressService {
  private readonly logger = new Logger(EpisodeProgressService.name);

  constructor(
    @Inject(EPISODE_PROGRESS_REPOSITORY)
    private readonly episodeProgressRepo: IEpisodeProgressRepository,
    @Inject(SHOW_STATUS_PORT)
    private readonly showStatusPort: IShowStatusPort,
    private readonly userMediaService: UserMediaService,
    private readonly savedItemsService: SavedItemsService,
    private readonly subscriptionsService: SubscriptionsService,
    private readonly rewatchesService: RewatchesService,
    @Inject(CLOCK_PORT)
    private readonly clock: IClockPort,
  ) {}

  async markWatched(userId: string, episodeId: string): Promise<void> {
    const episodeInfo = await this.episodeProgressRepo.getEpisodeMediaInfo(episodeId);

    if (!episodeInfo) {
      throw new NotFoundException(EPISODE_PROGRESS_ERRORS.NOT_FOUND(episodeId));
    }

    if (!this.hasAired(episodeInfo, this.clock.now())) {
      throw this.notAiredError(EPISODE_PROGRESS_ERRORS.NOT_AIRED(episodeId));
    }

    const { mediaItemId } = episodeInfo;
    const firstWatches = await this.rewatchesService.markWatched({
      userId,
      mediaItemId,
      episodeIds: [episodeId],
    });
    if (firstWatches.length === 0) return;

    await this.episodeProgressRepo.markWatched(userId, episodeId);
    await this.trySyncState(
      () =>
        this.syncStateAfterWatch(userId, episodeInfo.showId, episodeInfo.mediaItemId, {
          autoSubscribe: true,
        }),
      `sync state after watch: user=${userId}, media=${episodeInfo.mediaItemId}`,
    );
  }

  async markBatchWatched(
    userId: string,
    episodeIds: string[],
    { autoSubscribe, watchedAt, isFirstWatch }: BatchWatchOptions = { autoSubscribe: true },
  ): Promise<void> {
    const uniqueIds = [...new Set(episodeIds)];
    const { showId, mediaItemId, unairedCount } = await this.validateBatchAndGetInfo(uniqueIds);
    if (unairedCount > 0) {
      throw this.notAiredError(EPISODE_PROGRESS_ERRORS.BATCH_NOT_AIRED(unairedCount));
    }
    const firstWatches = isFirstWatch
      ? uniqueIds
      : await this.rewatchesService.markWatched({ userId, mediaItemId, episodeIds: uniqueIds });
    if (firstWatches.length === 0) return;

    await this.episodeProgressRepo.markManyWatched(userId, firstWatches, watchedAt);
    await this.trySyncState(
      () => this.syncStateAfterWatch(userId, showId, mediaItemId, { autoSubscribe }),
      `sync state after batch watch: user=${userId}, media=${mediaItemId}`,
    );
  }

  async markImportedEpisodes(
    userId: string,
    mediaItemId: string,
    episodes: readonly ImportedEpisode[],
  ): Promise<number> {
    const found = await this.episodeProgressRepo.findEpisodesByNumbers(mediaItemId, episodes);
    const nowMs = this.clock.now().getTime();
    const aired = found.filter((episode) =>
      hasEpisodeAired(episode.airedFrom?.getTime() ?? null, nowMs),
    );
    if (aired.length === 0) return 0;
    await this.markBatchWatched(
      userId,
      aired.map((episode) => episode.episodeId),
      {
        autoSubscribe: false,
        isFirstWatch: true,
        watchedAt: this.importedWatchTimes(aired, episodes, nowMs),
      },
    );
    return aired.length;
  }

  async markAllAiredWatched(userId: string, mediaItemId: string): Promise<number> {
    const episodeIds = await this.episodeProgressRepo.findAiredRegularEpisodeIds(
      mediaItemId,
      this.clock.now(),
    );
    for (let i = 0; i < episodeIds.length; i += MARK_ALL_CHUNK) {
      await this.markBatchWatched(userId, episodeIds.slice(i, i + MARK_ALL_CHUNK), {
        autoSubscribe: false,
        isFirstWatch: true,
        watchedAt: DATES_NOT_KNOWN,
      });
    }
    return episodeIds.length;
  }

  private importedWatchTimes(
    aired: readonly NumberedEpisode[],
    imported: readonly ImportedEpisode[],
    nowMs: number,
  ): Map<string, Date> {
    const sourceTimes = new Map(
      imported.map((episode) => [importedEpisodeKey(episode), episode.watchedAt]),
    );
    const times = new Map<string, Date>();
    for (const episode of aired) {
      const sourceTime = sourceTimes.get(
        importedEpisodeKey({ season: episode.seasonNumber, episode: episode.episodeNumber }),
      );
      const watchedMs = importedWatchTimeMs(
        parsedTimeMs(sourceTime),
        episode.airedFrom?.getTime() ?? null,
        nowMs,
      );
      if (watchedMs !== null) times.set(episode.episodeId, new Date(watchedMs));
    }
    return times;
  }

  async markUnwatched(userId: string, episodeId: string): Promise<void> {
    const episodeInfo = await this.episodeProgressRepo.getEpisodeMediaInfo(episodeId);
    const firstWatches = episodeInfo
      ? await this.rewatchesService.markUnwatched({
          userId,
          mediaItemId: episodeInfo.mediaItemId,
          episodeIds: [episodeId],
        })
      : [episodeId];
    if (firstWatches.length === 0) return;

    await this.episodeProgressRepo.markUnwatched(userId, episodeId);
    if (!episodeInfo) return;

    await this.trySyncState(
      () => this.syncStateAfterUnwatch(userId, episodeInfo.showId, episodeInfo.mediaItemId),
      `sync state after unwatch: user=${userId}, media=${episodeInfo.mediaItemId}`,
    );
  }

  async markBatchUnwatched(userId: string, episodeIds: string[]): Promise<void> {
    const uniqueIds = [...new Set(episodeIds)];
    const { showId, mediaItemId } = await this.validateBatchAndGetInfo(uniqueIds);
    const firstWatches = await this.rewatchesService.markUnwatched({
      userId,
      mediaItemId,
      episodeIds: uniqueIds,
    });
    if (firstWatches.length === 0) return;

    await this.episodeProgressRepo.markManyUnwatched(userId, firstWatches);
    await this.trySyncState(
      () => this.syncStateAfterUnwatch(userId, showId, mediaItemId),
      `sync state after batch unwatch: user=${userId}, media=${mediaItemId}`,
    );
  }

  async getShowProgress(userId: string, showId: string): Promise<ShowProgress> {
    const [firstProgress, rewatch] = await Promise.all([
      this.episodeProgressRepo.getShowProgress(userId, showId, this.clock.now()),
      this.rewatchesService.findProgress(userId, showId),
    ]);
    if (!rewatch) return { seasons: firstProgress, rewatch: null };
    const { viewingId, number, newEpisodeIds } = rewatch;
    return {
      seasons: seasonsDuringRewatch(firstProgress, rewatch),
      rewatch: { viewingId, number, newEpisodeIds },
    };
  }

  private hasAired(episode: EpisodeMediaInfo, now: Date): boolean {
    return hasEpisodeAired(episode.airedFrom?.getTime() ?? null, now.getTime());
  }

  private notAiredError(message: string): AppException {
    return new AppException(ErrorCode.EPISODE_NOT_AIRED, message, HttpStatus.BAD_REQUEST);
  }

  private async trySyncState(fn: () => Promise<void>, context: string): Promise<void> {
    try {
      await fn();
    } catch (error) {
      this.logger.warn(`Failed to ${context}`, error instanceof Error ? error.message : error);
    }
  }

  private async validateBatchAndGetInfo(
    episodeIds: string[],
  ): Promise<{ showId: string; mediaItemId: string; unairedCount: number }> {
    if (episodeIds.length === 0) {
      throw new BadRequestException(EPISODE_PROGRESS_ERRORS.EMPTY_BATCH);
    }

    const episodeInfo = await this.episodeProgressRepo.getEpisodeMediaInfo(episodeIds[0]);

    if (!episodeInfo) {
      throw new NotFoundException(EPISODE_PROGRESS_ERRORS.NOT_FOUND(episodeIds[0]));
    }

    const now = this.clock.now();
    const info = { showId: episodeInfo.showId, mediaItemId: episodeInfo.mediaItemId };

    if (episodeIds.length === 1) {
      return { ...info, unairedCount: this.hasAired(episodeInfo, now) ? 0 : 1 };
    }

    const { existingCount, distinctShowCount, unairedCount } =
      await this.episodeProgressRepo.validateEpisodeBatch(episodeIds, now);

    if (existingCount !== episodeIds.length) {
      throw new BadRequestException(
        EPISODE_PROGRESS_ERRORS.PARTIAL_NOT_FOUND(episodeIds.length, existingCount),
      );
    }

    if (distinctShowCount !== 1) {
      throw new BadRequestException(EPISODE_PROGRESS_ERRORS.DIFFERENT_SHOWS);
    }

    return { ...info, unairedCount };
  }

  /**
   * Auto-completes if all episodes watched (even if paused),
   * auto-starts watching if no state or planned.
   */
  private async syncStateAfterWatch(
    userId: string,
    showId: string,
    mediaItemId: string,
    { autoSubscribe }: WatchSyncOptions,
  ): Promise<void> {
    if (await this.rewatchesService.isActive(userId, mediaItemId)) return;

    const seasonProgress = await this.episodeProgressRepo.getShowProgress(
      userId,
      showId,
      this.clock.now(),
    );
    const totalEpisodes = seasonProgress.reduce((sum, s) => sum + s.totalCount, 0);
    const watchedEpisodes = seasonProgress.reduce((sum, s) => sum + s.watchedCount, 0);

    const currentState = await this.userMediaService.getState(userId, mediaItemId);

    // All episodes watched — decide between caught_up (ongoing) and completed (ended)
    if (totalEpisodes > 0 && watchedEpisodes === totalEpisodes) {
      const isOngoing = await this.showStatusPort.isOngoing(showId);
      const targetState = isOngoing ? USER_MEDIA_STATE.CAUGHT_UP : USER_MEDIA_STATE.COMPLETED;

      if (currentState?.state !== targetState) {
        await this.userMediaService.setState({
          userId,
          mediaItemId,
          state: targetState,
          stateImplied: true,
        });
        this.logger.log(
          `Auto-set user_media_state to '${targetState}' for user=${userId}, media=${mediaItemId} (${watchedEpisodes}/${totalEpisodes} episodes)`,
        );
      }
      if (autoSubscribe) await this.tryAutoSubscribe(userId, mediaItemId, currentState);
      await this.removeFromPlanLists(userId, mediaItemId, UNSAVE_CONTEXT.AUTO_FINISHED_AIRED);
      return;
    }

    // Paused → user must explicitly resume
    if (currentState?.state === USER_MEDIA_STATE.PAUSED) return;

    // Auto-subscribe for every non-paused, non-dropped watch event (idempotent)
    if (autoSubscribe) await this.tryAutoSubscribe(userId, mediaItemId, currentState);

    if (
      !currentState ||
      currentState.state === USER_MEDIA_STATE.PLANNED ||
      currentState.state === USER_MEDIA_STATE.CAUGHT_UP
    ) {
      await this.userMediaService.setState({
        userId,
        mediaItemId,
        state: USER_MEDIA_STATE.WATCHING,
        stateImplied: true,
      });

      await this.removeFromPlanLists(userId, mediaItemId, UNSAVE_CONTEXT.AUTO_STARTED_WATCHING);

      this.logger.log(
        `Auto-set user_media_state to 'watching' for user=${userId}, media=${mediaItemId}`,
      );
    }
  }

  private async removeFromPlanLists(
    userId: string,
    mediaItemId: string,
    context: UnsaveContext,
  ): Promise<void> {
    for (const list of PLAN_LISTS) {
      await this.savedItemsService.unsaveItem(userId, mediaItemId, list, context);
    }
  }

  /**
   * Attempts to auto-subscribe the user to new_season / new_episode
   * notifications for the show. Failures are logged and swallowed.
   *
   * Skipped when the show is dropped — the user explicitly stopped following it
   * (dropping auto-unsubscribes), so a stray watch event must not re-subscribe them.
   */
  private async tryAutoSubscribe(
    userId: string,
    mediaItemId: string,
    currentState: UserMediaState | null,
  ): Promise<void> {
    if (currentState?.state === USER_MEDIA_STATE.DROPPED) return;
    try {
      await this.subscriptionsService.autoSubscribeForShow(userId, mediaItemId);
    } catch (error) {
      this.logger.warn(
        `Auto-subscribe failed: user=${userId}, media=${mediaItemId}`,
        error instanceof Error ? error.message : error,
      );
    }
  }

  /**
   * 0 watched episodes: a row that only exists because of episode marks is removed;
   * anything the user chose themselves is kept.
   *
   * Completed/caught_up with episodes missing reverts to watching.
   */
  private async syncStateAfterUnwatch(
    userId: string,
    showId: string,
    mediaItemId: string,
  ): Promise<void> {
    if (await this.rewatchesService.isActive(userId, mediaItemId)) return;

    const seasonProgress = await this.episodeProgressRepo.getShowProgress(
      userId,
      showId,
      this.clock.now(),
    );
    const watchedEpisodes = seasonProgress.reduce((sum, s) => sum + s.watchedCount, 0);

    const currentState = await this.userMediaService.getState(userId, mediaItemId);
    if (!currentState) return;

    if (isDisposableImpliedEntry(currentState, watchedEpisodes)) {
      await this.userMediaService.deleteState(userId, mediaItemId);
      this.logger.log(
        `Removed implied user_media_state for user=${userId}, media=${mediaItemId} (0 episodes watched)`,
      );
      return;
    }

    if (
      currentState.state === USER_MEDIA_STATE.COMPLETED ||
      currentState.state === USER_MEDIA_STATE.CAUGHT_UP
    ) {
      await this.userMediaService.setState({
        userId,
        mediaItemId,
        state: USER_MEDIA_STATE.WATCHING,
        stateImplied: true,
      });
      this.logger.log(
        `Reverted user_media_state from '${currentState.state}' to 'watching' for user=${userId}, media=${mediaItemId}`,
      );
    }
  }
}
