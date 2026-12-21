import type { CsvRecord } from '@/pages/settings/lib/import/csv-table';
import { hasHeaders, type ImportFormat } from './import-format';
import { positiveInt, ratingFrom, type ImportItem, type ImportMediaKind } from './import-item';

const REQUIRED_HEADERS = ['title', 'original title', 'type', 'year'] as const;
const RATING_HEADER = 'my rating';
const STATUS_HEADER = 'status';
const COMMENT_HEADER = 'comment';
const PEOPLE_HEADERS = ['name', 'original name'] as const;

const EPISODE_TYPE = /еп[іi]зод|эпизод|episode/i;
const SHOW_TYPE = /сер[іи]ал|series|шоу|show/i;
const EPISODE_TITLE = /^(.+?)\s*\(S(\d+)E(\d+)\b.*\)\s*$/i;
const DATE_HEADER = 'date';
const LOCAL_DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/;

const STATUS_STATES: ReadonlyArray<[RegExp, ImportItem['state']]> = [
  [/^(переглянут|просмотрен|watched)/i, 'completed'],
  [/^(буду дивит|буду смотр|will watch|want to watch)/i, 'planned'],
  [/^(дивлюсь|смотрю|watching)/i, 'watching'],
  [/^(кинут|брошен|dropped)/i, 'dropped'],
];

interface EpisodeTitle {
  show: string;
  season: number;
  episode: number;
}

function watchedAtOf(raw: string | undefined): string | undefined {
  const match = LOCAL_DATE_TIME.exec(raw?.trim() ?? '');
  if (!match) return undefined;
  const [year, month, day, hours = 0, minutes = 0, seconds = 0] = match.slice(1).map(Number);
  const date = new Date(year, month - 1, day, hours, minutes, seconds);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

function mediaKind(type: string | undefined): ImportMediaKind | undefined {
  if (!type) return undefined;
  return SHOW_TYPE.test(type) ? 'show' : 'movie';
}

function isEpisodeRow(record: CsvRecord): boolean {
  return EPISODE_TYPE.test(record.type ?? '');
}

function episodeTitle(title: string | undefined): EpisodeTitle | undefined {
  const match = EPISODE_TITLE.exec(title?.trim() ?? '');
  if (!match) return undefined;
  return { show: match[1].trim(), season: Number(match[2]), episode: Number(match[3]) };
}

function stateOf(record: CsvRecord, rating: number | undefined): ImportItem['state'] | undefined {
  const status = record[STATUS_HEADER]?.trim();
  if (status === undefined) return rating !== undefined ? 'completed' : undefined;
  return STATUS_STATES.find(([pattern]) => pattern.test(status))?.[1];
}

function episodeItem(record: CsvRecord): Omit<ImportItem, 'state'> & Partial<ImportItem> {
  const original = episodeTitle(record['original title']);
  const local = episodeTitle(record.title);
  const numbers = original ?? local;
  return {
    state: numbers ? 'watching' : undefined,
    title: local?.show,
    originalTitle: original?.show,
    year: positiveInt(record.year),
    yearSource: 'episode',
    kind: 'show',
    episodes: numbers
      ? [
          {
            season: numbers.season,
            episode: numbers.episode,
            watchedAt: watchedAtOf(record[DATE_HEADER]),
          },
        ]
      : undefined,
  };
}

function titleItem(record: CsvRecord): Omit<ImportItem, 'state'> & Partial<ImportItem> {
  const rating = ratingFrom(record[RATING_HEADER]);
  return {
    rating,
    state: stateOf(record, rating),
    title: record.title || undefined,
    originalTitle: record['original title'] || undefined,
    year: positiveInt(record.year),
    kind: mediaKind(record.type),
    notes: record[COMMENT_HEADER]?.trim() || undefined,
  };
}

export const KINORIUM_FORMAT: ImportFormat = {
  matchesByTitle: true,
  detect: (table) => {
    if (!hasHeaders(table, REQUIRED_HEADERS)) return undefined;
    if (table.headers.includes(STATUS_HEADER)) return 'watchlist';
    return table.headers.includes(RATING_HEADER) ? 'ratings' : undefined;
  },
  toItem: (record) => (isEpisodeRow(record) ? episodeItem(record) : titleItem(record)),
  isOtherExport: (table) => hasHeaders(table, PEOPLE_HEADERS),
  isTitleRow: (record) => {
    if (isEpisodeRow(record)) {
      return (episodeTitle(record['original title']) ?? episodeTitle(record.title)) !== undefined;
    }
    return stateOf(record, ratingFrom(record[RATING_HEADER])) !== undefined;
  },
};
