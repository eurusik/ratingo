export const IMPORT_SOURCE = {
  KINOBAZA: 'kinobaza',
  IMDB: 'imdb',
  TMDB: 'tmdb',
  KINORIUM: 'kinorium',
} as const;
export type ImportSource = (typeof IMPORT_SOURCE)[keyof typeof IMPORT_SOURCE];

export const IMPORT_LIMITS = {
  MAX_ITEMS: 10_000,
  MAX_NOTES_LENGTH: 2000,
  MAX_EPISODES_PER_ITEM: 5000,
} as const;

export const IMPORT_STATE = {
  COMPLETED: 'completed',
  PLANNED: 'planned',
  WATCHING: 'watching',
  DROPPED: 'dropped',
} as const;
export type ImportState = (typeof IMPORT_STATE)[keyof typeof IMPORT_STATE];

export const YEAR_SOURCE = {
  RELEASE: 'release',
  EPISODE: 'episode',
} as const;
export type YearSource = (typeof YEAR_SOURCE)[keyof typeof YEAR_SOURCE];

export interface ImportedEpisode {
  season: number;
  episode: number;
  watchedAt?: string;
}

export const MEDIA_LOOKUP_PORT = Symbol('MEDIA_LOOKUP_PORT');
