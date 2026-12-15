import { utcDateFromDayId } from '@/common/utils/date.util';

import {
  alignableStoredEpisodes,
  alignableTmdbEpisodes,
  alignableTvMazeEpisodes,
  alignableTvMazeSchedule,
  storedSeasonNumbers,
} from './alignable-episodes';
import { type StoredEpisode } from './models/episode-details.model';
import { type NormalizedEpisode, type NormalizedSeason } from './models/normalized-media.model';

const day = utcDateFromDayId;

const tmdb = (
  tmdbId: number | undefined,
  number: number,
  details: Partial<NormalizedEpisode> = {},
): NormalizedEpisode => ({
  tmdbId,
  number,
  title: `Серія ${number}`,
  ...details,
});

const stored = (
  seasonNumber: number,
  number: number,
  details: Partial<StoredEpisode> = {},
): StoredEpisode => ({
  id: `s${seasonNumber}e${number}`,
  tmdbId: null,
  seasonNumber,
  number,
  title: `Episode title ${number}`,
  overview: null,
  airDate: day('20200101'),
  runtime: 30,
  stillPath: null,
  rating: null,
  ...details,
});

describe('alignableTmdbEpisodes', () => {
  it('lists localized episodes with English and localized titles, skipping specials and unidentified ones', () => {
    const episodes = alignableTmdbEpisodes(
      new Map([
        [0, [tmdb(1, 1)]],
        [1, [tmdb(11, 1, { airDate: day('20200101'), runtime: 30 }), tmdb(undefined, 2)]],
      ]),
      new Map([[1, [tmdb(11, 1, { title: 'Pilot' })]]]),
    );

    expect(episodes).toEqual([
      {
        tmdbEpisodeId: 11,
        season: 1,
        number: 1,
        titles: ['Pilot', 'Серія 1'],
        airDate: day('20200101'),
        runtime: 30,
      },
    ]);
  });
});

describe('alignableTvMazeEpisodes', () => {
  it('keeps only TVMaze-sourced episodes outside specials', () => {
    const seasons: NormalizedSeason[] = [
      { number: 0, episodes: [tmdb(undefined, 1)] },
      { number: 1, episodes: [tmdb(undefined, 1), tmdb(11, 2)] },
    ] as NormalizedSeason[];

    expect(alignableTvMazeEpisodes(seasons).map(({ season, number }) => [season, number])).toEqual([
      [1, 1],
    ]);
  });
});

describe('alignableStoredEpisodes', () => {
  it('keeps stored episodes without a TMDB id outside specials', () => {
    const ours = alignableStoredEpisodes([
      stored(0, 1),
      stored(1, 1),
      stored(1, 2, { tmdbId: 12 }),
    ]);

    expect(ours.map(({ season, number }) => [season, number])).toEqual([[1, 1]]);
  });
});

describe('storedSeasonNumbers', () => {
  it('lists each season once in ascending order', () => {
    expect(storedSeasonNumbers([stored(2, 1), stored(1, 1), stored(2, 2)])).toEqual([1, 2]);
  });
});

describe('alignableTvMazeSchedule', () => {
  it('aligns the episodes TVMaze lists and we store, by TVMaze title and date', () => {
    const ours = alignableTvMazeSchedule(
      [
        { seasonNumber: 1, number: 1, title: 'Pilot', airDate: day('20200101') },
        { seasonNumber: 1, number: 3, title: 'Tail TVMaze now lists', airDate: day('20200115') },
        { seasonNumber: 1, number: 4, title: 'Not stored yet', airDate: day('20200122') },
        { seasonNumber: 0, number: 1, title: 'Special', airDate: day('20200101') },
      ],
      [
        stored(1, 1, { title: 'Пілот', runtime: 42 }),
        stored(1, 2, { title: 'Marked, dropped by TVMaze' }),
        stored(1, 3, { tmdbId: 7 }),
        stored(0, 1),
      ],
    );

    expect(ours.map(({ number, titles, runtime }) => [number, titles, runtime])).toEqual([
      [1, ['Pilot'], 42],
      [3, ['Tail TVMaze now lists'], 30],
    ]);
  });
});
