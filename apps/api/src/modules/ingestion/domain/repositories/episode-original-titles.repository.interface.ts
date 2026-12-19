import {
  type EpisodeMissingOriginalTitle,
  type EpisodeOriginalTitleCandidate,
  type OriginalTitleFill,
  type StoredEpisodeOriginal,
} from '../models/episode-details.model';

import { type BackfillPage } from './backfill-page.interface';

export interface IEpisodeOriginalTitlesRepository {
  findCandidates(page: BackfillPage): Promise<EpisodeOriginalTitleCandidate[]>;
  findEpisodesMissingOriginalTitle(showId: string): Promise<EpisodeMissingOriginalTitle[]>;
  fillOriginalTitles(fills: readonly OriginalTitleFill[]): Promise<number>;
  findStoredOriginals(showTmdbId: number): Promise<StoredEpisodeOriginal[]>;
  copyUntranslatedTvMazeTitles(): Promise<number>;
  markChecked(showId: string, checkedAt: Date): Promise<void>;
}

export const EPISODE_ORIGINAL_TITLES_REPOSITORY = Symbol('EPISODE_ORIGINAL_TITLES_REPOSITORY');
