export interface EpisodeDetailsBackfillCandidate {
  showId: string;
  tmdbId: number;
}

export interface EpisodeTextsRefreshCandidate extends EpisodeDetailsBackfillCandidate {
  episodeTextsSyncedAt: Date | null;
}

export interface EpisodeTitleRepairCandidate extends EpisodeDetailsBackfillCandidate {
  imdbId: string;
}

export interface EpisodeDetailsCandidatePage {
  cursor?: string;
  limit: number;
  asOf: Date;
  checkedBefore: Date;
}

export interface EpisodeDetails {
  title: string | null;
  overview: string | null;
  airDate: Date | null;
  runtime: number | null;
  stillPath: string | null;
  rating: number | null;
}

export interface StoredEpisode extends EpisodeDetails {
  id: string;
  tmdbId: number | null;
  seasonNumber: number;
  number: number;
}

export interface EpisodeDetailsUpdate {
  id: string;
  next: EpisodeDetails;
  previous: EpisodeDetails;
}

export interface EpisodeOriginalTitleCandidate extends EpisodeDetailsBackfillCandidate {
  mediaItemId: string;
  imdbId: string | null;
  titles: string[];
  firstAirYear: number | null;
  originalLanguage: string | null;
}

export interface EpisodeMissingOriginalTitle {
  id: string;
  seasonNumber: number;
  number: number;
  tmdbId: number | null;
}

export interface OriginalTitleFill {
  id: string;
  originalTitle: string;
  originalTitleLanguage: string | null;
}

export interface StoredEpisodeOriginal {
  tmdbId: number;
  originalTitle: string | null;
  originalTitleLanguage: string | null;
}
