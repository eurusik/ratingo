import type { components } from '@ratingo/api-contract';

type ImportItemDto = components['schemas']['ImportItemDto'];
export type ImportEpisode = components['schemas']['ImportEpisodeDto'];

export type ImportFileKind = 'ratings' | 'watchlist';
export type ImportMediaKind = 'movie' | 'show';

export interface ImportItem {
  imdbId?: string;
  tmdbId?: number;
  rating?: number;
  state: ImportItemDto['state'];
  title?: string;
  originalTitle?: string;
  year?: number;
  kind?: ImportMediaKind;
  notes?: string;
  episodes?: ImportEpisode[];
  yearSource?: ImportItemDto['yearSource'];
}

export interface ParsedFile {
  items: ImportItem[];
  skippedRows: number;
}

export const FILE_KIND_STATE: Record<ImportFileKind, ImportItem['state']> = {
  ratings: 'completed',
  watchlist: 'planned',
};

const MAX_TITLE_LENGTH = 200;
const MAX_NOTES_LENGTH = 2000;
const MAX_EPISODES = 5000;
const MIN_RATING = 0.5;
const MAX_RATING = 10;

export function positiveInt(raw: string | undefined): number | undefined {
  const value = Number.parseInt(raw ?? '', 10);
  return Number.isNaN(value) || value <= 0 ? undefined : value;
}

export function ratingFrom(raw: string | undefined): number | undefined {
  const value = Number.parseFloat(raw ?? '');
  return value >= MIN_RATING && value <= MAX_RATING ? value : undefined;
}

export function imdbIdFrom(raw: string | undefined): string | undefined {
  const value = raw?.trim() ?? '';
  return value.startsWith('tt') ? value : undefined;
}

type MatchFields = Pick<
  ImportItem,
  'imdbId' | 'tmdbId' | 'title' | 'originalTitle' | 'year' | 'kind'
>;

export function searchTitleOf(item: MatchFields): string | undefined {
  return item.originalTitle || item.title || undefined;
}

export function isTitleSearchable(item: MatchFields): boolean {
  return searchTitleOf(item) !== undefined && item.year !== undefined && item.kind !== undefined;
}

export function hasIdentifier(item: Pick<ImportItem, 'imdbId' | 'tmdbId'>): boolean {
  return item.imdbId !== undefined || item.tmdbId !== undefined;
}

export function toImportItemDto({
  kind,
  title,
  originalTitle,
  notes,
  episodes,
  ...item
}: ImportItem): ImportItemDto {
  const dto: ImportItemDto = {
    ...item,
    title: title?.slice(0, MAX_TITLE_LENGTH),
    ...(notes && { notes: notes.slice(0, MAX_NOTES_LENGTH) }),
    ...(episodes?.length && { episodes: episodes.slice(0, MAX_EPISODES) }),
  };
  if (item.imdbId !== undefined || item.tmdbId !== undefined) return dto;
  return { ...dto, originalTitle: originalTitle?.slice(0, MAX_TITLE_LENGTH), mediaType: kind };
}
