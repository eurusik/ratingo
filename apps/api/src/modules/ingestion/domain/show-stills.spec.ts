import * as fc from 'fast-check';

import { addUtcDays, utcDateFromDayId } from '@/common/utils/date.util';
import { type TitleStill } from '@/modules/shared/contracts';
import { startOfEpisodeDay } from '@/modules/shared/episode-airing';

import { MAX_SHOW_STILLS } from './constants/title-stills.constants';
import { type EpisodePairRecord } from './models/episode-alignment.model';
import { type NormalizedEpisode } from './models/normalized-media.model';
import { toShowStills } from './show-stills';

const NOW = utcDateFromDayId('20270101');
const AIRED = utcDateFromDayId('20200501');
const AHEAD = addUtcDays(NOW, 31);

const episode = (
  number: number,
  overrides: Partial<NormalizedEpisode> = {},
): NormalizedEpisode => ({
  tmdbId: 1000 + number,
  number,
  title: `Серія ${number}`,
  airDate: AIRED,
  airDateDayOnly: true,
  stillPath: `/${number}.jpg`,
  ...overrides,
});
const pair = (tmdbEpisodeId: number, seasonNumber: number, number: number): EpisodePairRecord =>
  ({ tmdbEpisodeId, seasonNumber, number }) as EpisodePairRecord;
const collect = (
  seasons: [number, NormalizedEpisode[]][],
  pairs: readonly EpisodePairRecord[] = [],
): TitleStill[] => toShowStills({ seasons: new Map(seasons), pairs, now: NOW });
const pathsOf = (seasons: [number, NormalizedEpisode[]][]): string[] =>
  collect(seasons).map(({ path }) => path);

const anyEpisode = fc.record({
  number: fc.integer({ min: 1, max: 400 }),
  stillPath: fc.option(fc.integer({ min: 1, max: 500 }).map((id) => `/${id}.jpg`)),
  airDate: fc.constantFrom(AIRED, AHEAD, null),
});

describe('toShowStills', () => {
  it('goes by season and episode, whatever order TMDB answered in', () => {
    const second = [episode(1, { stillPath: '/2-1.jpg' })];
    const first = [episode(2, { stillPath: '/1-2.jpg' }), episode(1, { stillPath: '/1-1.jpg' })];

    expect(
      pathsOf([
        [2, second],
        [1, first],
      ]),
    ).toEqual(['/1-1.jpg', '/1-2.jpg', '/2-1.jpg']);
  });

  it('leaves out specials and episodes that nobody could have seen yet', () => {
    expect(
      pathsOf([
        [0, [episode(1, { stillPath: '/making-of.jpg' })]],
        [
          1,
          [
            episode(1),
            episode(2, { stillPath: null }),
            episode(3, { airDate: AHEAD }),
            episode(4, { airDate: null }),
          ],
        ],
      ]),
    ).toEqual(['/1.jpg']);
  });

  it('shows a still of an episode from midnight in Kyiv of its air day', () => {
    const airsToday = [episode(1, { airDate: NOW })];
    const midnight = startOfEpisodeDay(NOW);
    const at = (now: Date): TitleStill[] =>
      toShowStills({ seasons: new Map([[1, airsToday]]), pairs: [], now });

    expect(at(addUtcDays(midnight, -1))).toEqual([]);
    expect(at(midnight)).toHaveLength(1);
  });

  it('shows a picture two episodes share once, with the first of them', () => {
    const shared = '/shared.jpg';

    expect(
      collect([[1, [episode(1, { stillPath: shared }), episode(2, { stillPath: shared })]]]),
    ).toEqual([
      { path: shared, width: null, height: null, episode: { seasonNumber: 1, number: 1 } },
    ]);
  });

  it('names the newest episodes that are not paired yet while the numbers go in step', () => {
    const stills = collect(
      [
        [1, [episode(1), episode(2, { tmdbId: 1, stillPath: '/new.jpg' })]],
        [2, [episode(3, { tmdbId: 2, stillPath: '/unknown.jpg' })]],
      ],
      [pair(1001, 1, 1)],
    );

    expect(stills.map((still) => still.episode)).toEqual([
      { seasonNumber: 1, number: 1 },
      { seasonNumber: 1, number: 2 },
      null,
    ]);
  });

  it('names episodes by our list and leaves unnamed the ones it does not have', () => {
    const stills = collect(
      [[1, [episode(24), episode(25), episode(26)]]],
      [pair(1024, 1, 24), pair(1025, 2, 1), pair(1025, 2, 2)],
    );

    expect(stills.map((still) => still.episode)).toEqual([
      { seasonNumber: 1, number: 24 },
      { seasonNumber: 2, number: 1 },
      null,
    ]);
  });

  it('spreads the limit over the whole of a long show', () => {
    const seasons = [1, 2, 3, 4].map((season): [number, NormalizedEpisode[]] => [
      season,
      Array.from({ length: 100 }, (_, index) =>
        episode(index + 1, { stillPath: `/${season}-${index + 1}.jpg` }),
      ),
    ]);

    const stills = collect(seasons);

    expect(stills).toHaveLength(MAX_SHOW_STILLS);
    expect(stills[0].path).toBe('/1-1.jpg');
    expect(stills.filter(({ episode: from }) => from?.seasonNumber === 4)).toHaveLength(60);
  });

  it('never repeats a picture, goes over the limit or shows what has not aired', () => {
    fc.assert(
      fc.property(fc.array(fc.array(anyEpisode, { maxLength: 200 }), { maxLength: 4 }), (all) => {
        const seasons = all.map((episodes, season): [number, NormalizedEpisode[]] => [
          season,
          episodes.map(({ number, ...facts }) => episode(number, facts)),
        ]);
        const aired = new Set(
          all
            .slice(1)
            .flat()
            .filter(({ airDate }) => airDate === AIRED)
            .map(({ stillPath }) => stillPath),
        );

        const paths = pathsOf(seasons);

        expect(new Set(paths).size).toBe(paths.length);
        expect(paths.length).toBeLessThanOrEqual(MAX_SHOW_STILLS);
        expect(paths.every((path) => aired.has(path))).toBe(true);
      }),
    );
  });
});
