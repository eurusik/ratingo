import type { Episode, Season } from './season';

type PackedEpisode = Array<string | number | null>;

export interface PackedSeason {
  number: number;
  name?: string;
  episodes: PackedEpisode[];
}

type PackedField = Exclude<keyof Episode, 'seasonNumber'>;

const FIELDS_MOST_COMMON_FIRST = [
  'number',
  'id',
  'title',
  'airDate',
  'airedFrom',
  'runtimeMinutes',
  'rating',
  'stillPath',
  'originalTitle',
  'originalTitleLanguage',
] as const satisfies readonly PackedField[];

function packEpisode(episode: Episode): PackedEpisode {
  const values = FIELDS_MOST_COMMON_FIRST.map((field) => episode[field] ?? null);
  const lastFilled = values.findLastIndex((value) => value !== null);
  return values.slice(0, lastFilled + 1);
}

function unpackEpisode(values: PackedEpisode, seasonNumber: number): Episode {
  const filled = FIELDS_MOST_COMMON_FIRST.flatMap((field, index) => {
    const value = values[index] ?? null;
    return value === null ? [] : [[field, value]];
  });
  return { seasonNumber, ...Object.fromEntries(filled) } as Episode;
}

export function packSeasons(seasons: readonly Season[]): PackedSeason[] {
  return seasons.map((season) => ({ ...season, episodes: season.episodes.map(packEpisode) }));
}

export function unpackSeasons(seasons: readonly PackedSeason[]): Season[] {
  return seasons.map((season) => ({
    ...season,
    episodes: season.episodes.map((values) => unpackEpisode(values, season.number)),
  }));
}
