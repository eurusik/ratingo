import { type SeasonLayoutType } from '../constants/season-layout.constants';

import {
  type AlignableEpisode,
  type AlignableTmdbEpisode,
  type AlignedPair,
  type EpisodeKey,
} from './episode-alignment.model';

export interface SeasonPlan {
  layout: SeasonLayoutType;
  tvMazeSeasons: number[];
  tmdbSeasons: number[];
  seasonsStartingAlike: number[];
}

export interface PlacedEpisode extends EpisodeKey {
  airDate: Date | null;
  watched: boolean;
}

export interface SeasonSources {
  tvMaze: readonly AlignableEpisode[];
  tmdbSeasons: readonly number[];
  contestedSeasons: readonly number[];
  showStatus: string | null;
}

export interface SeasonLayoutFacts extends SeasonSources {
  tmdb: readonly AlignableTmdbEpisode[];
  pairs: readonly AlignedPair<AlignableEpisode, AlignableTmdbEpisode>[];
  stored: readonly PlacedEpisode[];
  nowMs: number;
}
