import { type MediaType } from '@/common/enums/media-type.enum';

export const SOURCE_WRITES_PORT = Symbol('SOURCE_WRITES_PORT');

interface WrittenEpisode {
  seasonNumber: number;
  episodeNumber: number;
  originalTitle: string | null;
  airDate: Date | null;
}

export interface WrittenSeasons {
  episodes: readonly WrittenEpisode[];
  completeSeasons: readonly number[];
  onlySeasonsLeft: readonly number[] | null;
}

export interface TitleWrite {
  type: MediaType;
  tmdbId: number;
  seasons: WrittenSeasons | null;
}

interface EpisodeTexts {
  title: string | null;
  overview: string | null;
}

export interface EpisodeTextChange {
  id: string;
  previous: EpisodeTexts;
  next: EpisodeTexts;
}

export interface SourceWritesPort {
  writeTitle<Result>(title: TitleWrite, write: (tx: unknown) => Promise<Result>): Promise<Result>;

  writeEpisodeChanges<Change extends EpisodeTextChange, Result>(
    changes: readonly Change[],
    write: (tx: unknown, changes: readonly Change[]) => Promise<Result>,
  ): Promise<Result>;
}
