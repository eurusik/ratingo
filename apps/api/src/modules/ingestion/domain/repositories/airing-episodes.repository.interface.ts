export interface AiringEpisodesQuery {
  tmdbIds: number[];
  from: Date;
  to: Date;
}

export interface AiringEpisode {
  id: string;
  tmdbId: number;
  season: number;
  episode: number;
  airDate: Date;
  airDateDayOnly: boolean | null;
}

export interface ReleaseSample extends Pick<AiringEpisode, 'airDate' | 'airDateDayOnly'> {
  episodeId: string;
  sampledAt: Date;
  watchingNow: number | null;
  watchers: number | null;
  plays: number | null;
}

export interface IAiringEpisodesRepository {
  findFirstOfEachRelease(query: AiringEpisodesQuery): Promise<AiringEpisode[]>;
  saveReleaseSamples(samples: ReleaseSample[]): Promise<void>;
  deleteReleaseSamplesBefore(cutoff: Date): Promise<void>;
}

export const AIRING_EPISODES_REPOSITORY = Symbol('AIRING_EPISODES_REPOSITORY');
