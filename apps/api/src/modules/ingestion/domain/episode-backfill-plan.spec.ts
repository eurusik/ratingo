import { addUtcDays, utcDateFromDayId } from '@/common/utils/date.util';

import {
  episodeDetailsUpdates,
  needsTmdbDetails,
  realignedDetailsUpdates,
  seasonsMissingDetails,
} from './episode-backfill-plan';
import { type StoredEpisode } from './models/episode-details.model';
import { type TvMazeEpisodeText } from './models/episode-sources.model';
import { type NormalizedEpisode } from './models/normalized-media.model';

const day = utcDateFromDayId;
const NOW_MS = addUtcDays(day('20261127'), 0.5).getTime();
const complete = {
  title: 'Пілот',
  overview: 'Опис',
  airDate: day('20200101'),
  runtime: 45,
  stillPath: '/still.jpg',
  rating: 8,
};
const stored = (
  seasonNumber: number,
  number: number,
  details: Partial<StoredEpisode> = {},
): StoredEpisode => ({
  id: `s${seasonNumber}e${number}`,
  tmdbId: null,
  seasonNumber,
  number,
  ...complete,
  ...details,
});
const tmdb = (number: number, details: Partial<NormalizedEpisode> = {}): NormalizedEpisode => ({
  number,
  title: `Серія ${number}`,
  ...details,
});
const twins = (entries: [string, NormalizedEpisode][]): Map<string, NormalizedEpisode> =>
  new Map(entries);

describe('needsTmdbDetails', () => {
  it.each([
    ['an English title', { title: 'Pilot' }],
    ['a placeholder title', { title: 'Серія 1' }],
    ['an English overview', { overview: 'English' }],
    ['no air date', { airDate: null }],
    ['an aired episode without runtime', { runtime: null }],
    ['an aired episode without still', { stillPath: null }],
    ['an aired episode without rating', { rating: null }],
  ])('needs TMDB for %s', (_case, gap) => {
    expect(needsTmdbDetails(stored(1, 1, gap), NOW_MS)).toBe(true);
  });

  it('does not count a missing still, runtime or rating before the episode airs', () => {
    const upcoming = stored(1, 1, {
      airDate: day('20261205'),
      runtime: null,
      stillPath: null,
      rating: null,
    });

    expect(needsTmdbDetails(upcoming, NOW_MS)).toBe(false);
  });

  it('does not need TMDB for a complete Ukrainian episode', () => {
    expect(needsTmdbDetails(stored(1, 1), NOW_MS)).toBe(false);
  });

  it('lists each season with a gap once, in order', () => {
    expect(
      seasonsMissingDetails(
        [
          stored(3, 1, { title: 'Return' }),
          stored(1, 1),
          stored(3, 2, { stillPath: null }),
          stored(2, 1, { runtime: null }),
        ],
        NOW_MS,
      ),
    ).toEqual([2, 3]);
  });
});

describe('episodeDetailsUpdates', () => {
  it('updates only episodes that change and keeps what TMDB lacks', () => {
    const updates = episodeDetailsUpdates(
      [
        stored(1, 1, { title: 'Pilot', overview: 'English', stillPath: null }),
        stored(1, 2, { title: 'Second' }),
        stored(1, 3, { title: 'Third', runtime: null }),
        stored(1, 4, { title: 'Unpaired', stillPath: null }),
      ],
      twins([
        ['1:1', tmdb(1, { title: 'Пілот', overview: 'Опис', stillPath: '/1.jpg' })],
        ['1:2', tmdb(2, { overview: 'Інший опис', stillPath: '/other.jpg' })],
        ['1:3', tmdb(3, { runtime: null })],
      ]),
      NOW_MS,
    );

    expect(updates).toEqual([
      {
        id: 's1e1',
        next: { ...complete, stillPath: '/1.jpg' },
        previous: { ...complete, title: 'Pilot', overview: 'English', stillPath: null },
      },
      {
        id: 's1e2',
        next: { ...complete, title: 'Second', overview: 'Інший опис' },
        previous: { ...complete, title: 'Second' },
      },
    ]);
  });

  it('keeps our air date over a drifting TMDB one', () => {
    const updates = episodeDetailsUpdates(
      [stored(1, 7, { title: 'Go Beavers', airDate: day('19970913'), stillPath: null })],
      twins([['1:7', tmdb(7, { title: 'Вперед, бобри!', airDate: day('19970511') })]]),
      NOW_MS,
    );

    expect(updates.map(({ next }) => [next.title, next.airDate])).toEqual([
      ['Вперед, бобри!', day('19970913')],
    ]);
  });
});

describe('realignedDetailsUpdates', () => {
  const tvMaze = (
    number: number,
    title: string,
    overview: string | null = null,
  ): TvMazeEpisodeText => ({ seasonNumber: 5, number, title, overview });

  it('replaces text and still taken from the wrong TMDB episode', () => {
    const updates = realignedDetailsUpdates(
      [
        stored(5, 1, { title: 'Чекання', overview: 'Опис чекання', stillPath: '/waiting.jpg' }),
        stored(5, 2, { title: 'Чекання', stillPath: null }),
      ],
      [tvMaze(1, 'Rise and Shine', 'English summary'), tvMaze(2, 'Waiting')],
      twins([
        ['5:2', tmdb(1, { title: 'Чекання', overview: 'Опис чекання', stillPath: '/waiting.jpg' })],
      ]),
      NOW_MS,
    );

    expect(updates).toEqual([
      {
        id: 's5e1',
        next: {
          ...complete,
          title: 'Rise and Shine',
          overview: 'English summary',
          stillPath: null,
        },
        previous: {
          ...complete,
          title: 'Чекання',
          overview: 'Опис чекання',
          stillPath: '/waiting.jpg',
        },
      },
      {
        id: 's5e2',
        next: {
          ...complete,
          title: 'Чекання',
          overview: 'Опис чекання',
          stillPath: '/waiting.jpg',
        },
        previous: { ...complete, title: 'Чекання', stillPath: null },
      },
    ]);
  });

  it('keeps the Ukrainian text and still of an unpaired episode that no other twin owns', () => {
    const updates = realignedDetailsUpdates(
      [stored(5, 1, { title: 'Свій заголовок', overview: 'Свій опис', stillPath: '/own.jpg' })],
      [tvMaze(1, 'Own title', 'Own summary')],
      twins([
        ['5:2', tmdb(2, { title: 'Інший', overview: 'Інший опис', stillPath: '/other.jpg' })],
      ]),
      NOW_MS,
    );

    expect(updates).toEqual([]);
  });

  it('keeps a TVMaze still and a Ukrainian title nobody else owns', () => {
    const tvMazeStill = 'https://static.tvmaze.com/1.jpg';
    const updates = realignedDetailsUpdates(
      [
        stored(5, 1, { title: 'Rise and Shine', overview: null, stillPath: tvMazeStill }),
        stored(5, 2, { tmdbId: 99, title: 'Хвіст' }),
      ],
      [tvMaze(1, 'Rise and Shine'), tvMaze(2, 'Tail')],
      twins([]),
      NOW_MS,
    );

    expect(updates).toEqual([]);
  });
});
