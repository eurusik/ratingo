import type { EpisodeAddress } from './episode-address.entity';

export interface EpisodeAnchor {
  originalTitle: string | null;
  titleIsUnique: boolean;
  airDay: string | null;
  seasonSize: number;
}

export interface SourceEpisode extends EpisodeAddress {
  originalTitle: string | null;
  airDay: string | null;
}

export interface EpisodeListing {
  episodes: readonly SourceEpisode[];
  previousEpisodes: readonly SourceEpisode[];
}

export interface SourceSeasons {
  episodes: readonly SourceEpisode[];
  completeSeasons: readonly number[];
  removedSeasons: readonly number[];
}
