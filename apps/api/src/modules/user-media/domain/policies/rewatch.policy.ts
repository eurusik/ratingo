import { type RewatchProgress } from '../entities/rewatch.entity';
import {
  FINISHED_SHOW_STATES,
  type FinishedShowState,
  USER_MEDIA_STATE,
  type UserMediaState,
} from '../entities/user-media-state.entity';
import { type SeasonProgressInfo } from '../repositories/episode-progress.repository.interface';

export interface AfterRewatchFacts {
  isOngoing: boolean;
  hasFirstProgress: boolean;
  hasNewUnwatchedEpisode: boolean;
}

export function isWatchedShow(entry: Pick<UserMediaState, 'state'>): boolean {
  return FINISHED_SHOW_STATES.some((state) => state === entry.state);
}

export function stateAfterRewatch({
  isOngoing,
  hasFirstProgress,
  hasNewUnwatchedEpisode,
}: AfterRewatchFacts): FinishedShowState | typeof USER_MEDIA_STATE.WATCHING {
  if (!hasFirstProgress) return USER_MEDIA_STATE.COMPLETED;
  if (hasNewUnwatchedEpisode) return USER_MEDIA_STATE.WATCHING;
  return isOngoing ? USER_MEDIA_STATE.CAUGHT_UP : USER_MEDIA_STATE.COMPLETED;
}

export function seasonsDuringRewatch(
  firstProgress: readonly SeasonProgressInfo[],
  { episodes }: Pick<RewatchProgress, 'episodes'>,
): SeasonProgressInfo[] {
  const repeated = new Set(episodes.map(({ episodeId }) => episodeId));
  return firstProgress.map((season) => {
    const watchedEpisodeIds = [
      ...episodes
        .filter(({ seasonNumber, isWatched }) => isWatched && seasonNumber === season.seasonNumber)
        .map(({ episodeId }) => episodeId),
      ...season.watchedEpisodeIds.filter((episodeId) => !repeated.has(episodeId)),
    ];
    return { ...season, watchedCount: watchedEpisodeIds.length, watchedEpisodeIds };
  });
}
