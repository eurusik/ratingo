export interface StillEpisode {
  seasonNumber: number;
  number: number;
}

export interface TitleStill {
  path: string;
  width: number | null;
  height: number | null;
  episode: StillEpisode | null;
}

export interface CheckedStill extends TitleStill {
  excluded?: true;
}
