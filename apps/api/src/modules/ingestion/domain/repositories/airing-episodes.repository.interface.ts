export interface AiringEpisodesQuery {
  tmdbIds: number[];
  from: Date;
  to: Date;
  limit: number;
}

export interface AiringEpisode {
  tmdbId: number;
  season: number;
  episode: number;
  airDate: Date;
  airDateDayOnly: boolean | null;
}

export interface IAiringEpisodesRepository {
  findFirstOfEachRelease(query: AiringEpisodesQuery): Promise<AiringEpisode[]>;
}

export const AIRING_EPISODES_REPOSITORY = Symbol('AIRING_EPISODES_REPOSITORY');
