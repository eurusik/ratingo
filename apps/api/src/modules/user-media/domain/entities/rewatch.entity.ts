export interface ActiveRewatch {
  viewingId: string;
  number: number;
}

interface RewatchEpisode {
  episodeId: string;
  seasonNumber: number;
  isWatched: boolean;
}

export interface RewatchProgress extends ActiveRewatch {
  episodes: RewatchEpisode[];
  newEpisodeIds: string[];
}
