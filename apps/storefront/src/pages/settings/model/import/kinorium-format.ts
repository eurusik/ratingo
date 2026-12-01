import type { CsvRecord } from '@/pages/settings/lib/import/csv-table';
import { hasHeaders, type ImportFormat } from './import-format';
import { positiveInt, ratingFrom, type ImportItem, type ImportMediaKind } from './import-item';

const REQUIRED_HEADERS = ['title', 'original title', 'type', 'year'] as const;
const RATING_HEADER = 'my rating';
const STATUS_HEADER = 'status';
const PEOPLE_HEADERS = ['name', 'original name'] as const;

const EPISODE_TYPE = /еп[іi]зод|эпизод|episode/i;
const SHOW_TYPE = /сер[іи]ал|series|шоу|show/i;
const WATCHED_STATUS = /^(переглянут|просмотрен|watched)/i;
const PLANNED_STATUS = /^(буду дивит|буду смотр|will watch|want to watch)/i;

function mediaKind(type: string | undefined): ImportMediaKind | undefined {
  if (!type) return undefined;
  return SHOW_TYPE.test(type) ? 'show' : 'movie';
}

function stateOf(record: CsvRecord, rating: number | undefined): ImportItem['state'] | undefined {
  const status = record[STATUS_HEADER]?.trim();
  if (status === undefined) return rating !== undefined ? 'completed' : undefined;
  if (WATCHED_STATUS.test(status)) return 'completed';
  if (PLANNED_STATUS.test(status)) return 'planned';
  return undefined;
}

export const KINORIUM_FORMAT: ImportFormat = {
  matchesByTitle: true,
  detect: (table) => {
    if (!hasHeaders(table, REQUIRED_HEADERS)) return undefined;
    if (table.headers.includes(STATUS_HEADER)) return 'watchlist';
    return table.headers.includes(RATING_HEADER) ? 'ratings' : undefined;
  },
  toItem: (record) => {
    const rating = ratingFrom(record[RATING_HEADER]);
    return {
      rating,
      state: stateOf(record, rating),
      title: record.title || undefined,
      originalTitle: record['original title'] || undefined,
      year: positiveInt(record.year),
      kind: mediaKind(record.type),
    };
  },
  isOtherExport: (table) => hasHeaders(table, PEOPLE_HEADERS),
  isTitleRow: (record) => {
    if (EPISODE_TYPE.test(record.type ?? '')) return false;
    return stateOf(record, ratingFrom(record[RATING_HEADER])) !== undefined;
  },
};
