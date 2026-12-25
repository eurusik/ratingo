import { type ImportedEpisode } from '../constants/import.constants';

export const EPISODE_PROGRESS_REPOSITORY = Symbol('EPISODE_PROGRESS_REPOSITORY');

export interface SeasonProgressInfo {
  seasonNumber: number;
  watchedCount: number;
  totalCount: number;
  watchedEpisodeIds: string[];
}

/** Subset of episode data needed for user-media state sync. */
export interface EpisodeMediaInfo {
  episodeId: string;
  showId: string;
  mediaItemId: string;
  seasonNumber: number;
  episodeNumber: number;
  airedFrom: Date | null;
}

export type NumberedEpisode = Pick<
  EpisodeMediaInfo,
  'episodeId' | 'airedFrom' | 'seasonNumber' | 'episodeNumber'
>;

/** Result of validating a batch of episode IDs. */
export interface EpisodeBatchValidation {
  existingCount: number;
  distinctShowCount: number;
  unairedCount: number;
}

export interface IEpisodeProgressRepository {
  markWatched(userId: string, episodeId: string): Promise<void>;
  markUnwatched(userId: string, episodeId: string): Promise<void>;
  getShowProgress(userId: string, showId: string, asOf: Date): Promise<SeasonProgressInfo[]>;
  getWatchedEpisodeIds(userId: string, showId: string): Promise<string[]>;
  markManyWatched(
    userId: string,
    episodeIds: string[],
    watchedAt?: ReadonlyMap<string, Date>,
  ): Promise<void>;
  findEpisodesByNumbers(
    mediaItemId: string,
    episodes: readonly ImportedEpisode[],
  ): Promise<NumberedEpisode[]>;
  markManyUnwatched(userId: string, episodeIds: string[]): Promise<void>;
  findAiredRegularEpisodeIds(mediaItemId: string, asOf: Date): Promise<string[]>;
  validateEpisodeBatch(episodeIds: string[], asOf: Date): Promise<EpisodeBatchValidation>;
  getEpisodeMediaInfo(episodeId: string): Promise<EpisodeMediaInfo | null>;
  countWatchedForMedia(userId: string, mediaItemId: string): Promise<number>;
  deleteAllForMedia(userId: string, mediaItemId: string): Promise<void>;
}
