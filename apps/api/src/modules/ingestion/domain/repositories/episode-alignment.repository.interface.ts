import {
  type EpisodePairRecord,
  type ShowEpisodeAlignment,
  type StoredShowAlignment,
} from '../models/episode-alignment.model';
import { type PlacedEpisode } from '../models/season-layout.model';
import { type StoredTvMazeShowLookup } from '../models/tvmaze-show-lookup.model';

import { type BackfillPage } from './backfill-page.interface';

export interface EpisodeAlignmentCandidate {
  showId: string;
  tmdbId: number;
}

export interface IEpisodeAlignmentRepository {
  findShowId(tmdbId: number): Promise<string | null>;
  findTvMazeLookup(showId: string): Promise<StoredTvMazeShowLookup | null>;
  findPlacedEpisodes(tmdbId: number): Promise<PlacedEpisode[]>;
  find(showId: string): Promise<StoredShowAlignment | null>;
  save(
    showId: string,
    alignment: ShowEpisodeAlignment,
    pairs: readonly EpisodePairRecord[],
    alignedAt: Date,
  ): Promise<number>;
  findOutdated(page: BackfillPage, version: number): Promise<EpisodeAlignmentCandidate[]>;
}

export const EPISODE_ALIGNMENT_REPOSITORY = Symbol('EPISODE_ALIGNMENT_REPOSITORY');
