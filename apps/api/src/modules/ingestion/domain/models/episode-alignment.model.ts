import { type PairMethodType } from '../constants/episode-alignment.constants';

export interface AlignableEpisode {
  season: number;
  number: number;
  titles: readonly (string | null | undefined)[];
  airDate: Date | null | undefined;
  runtime: number | null | undefined;
}

export interface AlignableTmdbEpisode extends AlignableEpisode {
  tmdbEpisodeId: number;
}

export interface AlignedPair<Ours extends AlignableEpisode, Tmdb extends AlignableTmdbEpisode> {
  ours: Ours[];
  tmdb: Tmdb[];
  method: PairMethodType;
  confidence: number;
}

export interface EpisodeAlignment<
  Ours extends AlignableEpisode,
  Tmdb extends AlignableTmdbEpisode,
> {
  pairs: AlignedPair<Ours, Tmdb>[];
  unpairedTmdb: Tmdb[];
}
