import type { WatchStats } from '@/shared/api';

type Bucket = WatchStats['buckets'][number];
type PeriodTitle = WatchStats['titles'][number];

export const DECEMBER_27 = new Date(2026, 11, 27, 12).getTime();

const DAYS_IN_DECEMBER = 31;

export function media(overrides: Partial<PeriodTitle['media']>): PeriodTitle['media'] {
  return {
    id: 'movie',
    type: 'movie',
    title: 'Матриця',
    slug: 'matrix',
    poster: null,
    releaseDate: '1999-03-31T00:00:00.000Z',
    ...overrides,
  };
}

const MOVIE = media({});
const SHOW = media({ id: 'show', type: 'show', title: 'Ведмідь', slug: 'bear' });

export function bucket(key: string, overrides: Partial<Bucket> = {}): Bucket {
  return { key, movies: 0, episodes: 0, minutes: 0, titles: [], ...overrides };
}

function decemberDays(): Bucket[] {
  return Array.from({ length: DAYS_IN_DECEMBER }, (_, index) => {
    const key = `2026-12-${String(index + 1).padStart(2, '0')}`;
    if (key === '2026-12-05') {
      return bucket(key, {
        episodes: 3,
        minutes: 95,
        titles: [{ mediaItemId: 'show', minutes: 95, count: 3, isRepeat: false }],
      });
    }
    if (key === '2026-12-13') {
      return bucket(key, {
        movies: 1,
        minutes: 136,
        titles: [{ mediaItemId: 'movie', minutes: 136, count: 1, isRepeat: true }],
      });
    }
    return bucket(key);
  });
}

type StatsOverrides = Partial<Omit<WatchStats, 'period' | 'totals'>> & {
  period?: Partial<WatchStats['period']>;
  totals?: Partial<WatchStats['totals']>;
};

export function decemberStats({ period, totals, ...rest }: StatsOverrides = {}): WatchStats {
  return {
    isEmptyHistory: false,
    period: {
      mode: 'month',
      key: '2026-12',
      isCurrent: true,
      hasPrevious: true,
      hasNext: false,
      latestWatchedKey: '2026-12',
      ...period,
    },
    totals: {
      minutes: 231,
      movies: { count: 1, minutes: 136, repeats: 1 },
      episodes: { count: 3, minutes: 95, repeats: 0 },
      untimed: 0,
      ...totals,
    },
    comparison: { key: '2026-11', basis: 'same_days', minutes: 111 },
    buckets: decemberDays(),
    offChartMinutes: 0,
    titles: [
      { media: MOVIE, minutes: 136, count: 1, isRepeat: true, atOnceCount: 0 },
      { media: SHOW, minutes: 95, count: 3, isRepeat: false, atOnceCount: 0 },
    ],
    mostRewatched: [],
    ...rest,
  };
}

export function yearStats(overrides: StatsOverrides = {}): WatchStats {
  return decemberStats({
    comparison: null,
    buckets: Array.from({ length: 12 }, (_, index) =>
      bucket(`2026-${String(index + 1).padStart(2, '0')}`),
    ).with(9, bucket('2026-10', { movies: 2, episodes: 5, minutes: 600 })),
    ...overrides,
    period: { mode: 'year', key: '2026', latestWatchedKey: '2026', ...overrides.period },
  });
}

export function nothingWatched(period: Partial<WatchStats['period']>): WatchStats {
  return decemberStats({
    period,
    totals: {
      minutes: 0,
      movies: { count: 0, minutes: 0, repeats: 0 },
      episodes: { count: 0, minutes: 0, repeats: 0 },
    },
    comparison: null,
    titles: [],
    buckets: decemberDays().map(({ key }) => bucket(key)),
  });
}
