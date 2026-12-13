export const MEDIA_PROGRESS_READER = Symbol('MEDIA_PROGRESS_READER');

export type MediaProgress =
  | { kind: 'show'; season: number | null; episode: number | null; finished: boolean }
  | { kind: 'movie'; watched: boolean };

export interface TrackedTitleCounts {
  shows: number;
  movies: number;
}

export interface IMediaProgressReader {
  getProgress(userId: string, mediaItemId: string): Promise<MediaProgress | null>;

  countTracked(userId: string): Promise<TrackedTitleCounts>;
}
