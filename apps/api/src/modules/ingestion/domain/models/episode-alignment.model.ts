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
  oversizedWindows: number;
}

export interface EpisodeKey {
  seasonNumber: number;
  number: number;
}

export interface EpisodePairRecord extends EpisodeKey {
  tmdbEpisodeId: number;
  tmdbSeason: number;
  tmdbNumber: number;
  part: number;
  method: PairMethodType;
  confidence: number;
}

export type TmdbSeasonFingerprints = Record<string, string>;

export interface ShowEpisodeAlignment {
  oursFingerprint: string;
  tmdbFingerprints: TmdbSeasonFingerprints;
  version: number;
  aired: number;
  paired: number;
}

export interface StoredShowAlignment {
  alignment: ShowEpisodeAlignment;
  pairs: EpisodePairRecord[];
}
