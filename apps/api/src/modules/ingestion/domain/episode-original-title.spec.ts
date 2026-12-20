import fc from 'fast-check';

import { MS_PER_DAY } from '@/common/constants';
import { addUtcDays, utcDateFromDayId } from '@/common/utils/date.util';

import { ENGLISH_EPISODE_NAME_RETRY_DAYS } from './constants/episode-details.constants';
import {
  hasTmdbEpisodesWithoutOriginal,
  hasTvMazeEpisodes,
  isTvMazeNameMatch,
  originalTitleFills,
  seasonsMissingOriginalTitles,
  seasonsWithTmdbEpisodes,
  withEnglishOriginalTitles,
  withSourceTitleLanguage,
  withStoredOriginalTitles,
} from './episode-original-title';
import {
  type EpisodeMissingOriginalTitle,
  type StoredEpisodeOriginal,
} from './models/episode-details.model';
import { type NormalizedEpisode, type NormalizedSeason } from './models/normalized-media.model';
import { sourceNameLanguage } from './source-name-language';

const TODAY = utcDateFromDayId('20261214');
const NOW = TODAY.getTime();
const daysAgo = (days: number): Date => addUtcDays(TODAY, -days);

function bySeason(seasons: Record<number, NormalizedEpisode[]>): Map<number, NormalizedEpisode[]> {
  return new Map(Object.entries(seasons).map(([season, episodes]) => [Number(season), episodes]));
}

const season = (number: number, episodes: NormalizedEpisode[]): NormalizedSeason => ({
  number,
  episodes,
});

const tmdbEpisode = fc.record({
  tmdbId: fc.option(fc.integer({ min: 1, max: 40 }), { nil: undefined }),
  number: fc.integer({ min: 1, max: 30 }),
  title: fc.string({ maxLength: 12 }),
  originalTitle: fc.option(fc.string({ maxLength: 12 }), { nil: undefined }),
  airDate: fc.option(
    fc.integer({ min: -60, max: 60 }).map((days) => daysAgo(days)),
    { nil: null },
  ),
});
const seasons = fc.array(
  fc.record({
    number: fc.integer({ min: 1, max: 5 }),
    episodes: fc.array(tmdbEpisode, { maxLength: 8 }),
  }),
  { maxLength: 4 },
);
const englishNames = fc
  .array(
    fc.record({
      tmdbId: fc.integer({ min: 1, max: 40 }),
      number: fc.integer({ min: 1, max: 30 }),
      title: fc.string({ maxLength: 12 }),
    }),
    { maxLength: 20 },
  )
  .map((episodes) => bySeason({ 1: episodes }));
const storedOriginals = fc.array(
  fc.record({
    tmdbId: fc.integer({ min: 1, max: 40 }),
    originalTitle: fc.option(fc.string({ maxLength: 12 }), { nil: null }),
    originalTitleLanguage: fc.option(fc.constantFrom('en', 'ja'), { nil: null }),
  }),
  { maxLength: 20 },
);

describe('originalTitleFills', () => {
  const stored: EpisodeMissingOriginalTitle[] = [
    { id: 'tvmaze-ep', seasonNumber: 3, number: 8, tmdbId: null },
    { id: 'tmdb-ep', seasonNumber: 1, number: 2, tmdbId: 501 },
    { id: 'unknown-ep', seasonNumber: 3, number: 9, tmdbId: null },
  ];

  it('takes the TVMaze name in the show language first, then the TMDB English name', () => {
    const fills = originalTitleFills(
      stored,
      [
        { seasonNumber: 3, number: 8, title: 'The Adhesive Duck Deficiency' },
        { seasonNumber: 1, number: 2, title: 'The Big Bran Hypothesis' },
      ],
      bySeason({ 1: [{ tmdbId: 501, number: 7, title: 'The Second' }] }),
      'en',
    );

    expect(fills).toEqual([
      {
        id: 'tvmaze-ep',
        originalTitle: 'The Adhesive Duck Deficiency',
        originalTitleLanguage: 'en',
      },
      { id: 'tmdb-ep', originalTitle: 'The Big Bran Hypothesis', originalTitleLanguage: 'en' },
    ]);
  });

  it('labels a TVMaze name with the show language even on an episode with a TMDB id', () => {
    const fills = originalTitleFills(
      [{ id: 'paired', seasonNumber: 1, number: 1, tmdbId: 77 }],
      [{ seasonNumber: 1, number: 1, title: 'Безупречная' }],
      bySeason({ 1: [{ tmdbId: 77, number: 1, title: 'Flawless' }] }),
      'ru',
    );

    expect(fills).toEqual([
      { id: 'paired', originalTitle: 'Безупречная', originalTitleLanguage: 'ru' },
    ]);
  });

  it('labels a romanised TVMaze name of a Japanese show as English', () => {
    const fills = originalTitleFills(
      [
        { id: 'latin', seasonNumber: 1, number: 1, tmdbId: null },
        { id: 'kana', seasonNumber: 1, number: 2, tmdbId: null },
      ],
      [
        { seasonNumber: 1, number: 1, title: 'Ryomen Sukuna' },
        { seasonNumber: 1, number: 2, title: '両面宿儺' },
      ],
      bySeason({}),
      'ja',
    );

    expect(fills.map(({ originalTitleLanguage }) => originalTitleLanguage)).toEqual(['en', 'ja']);
  });

  it('falls back to the TMDB English name in English when TVMaze has none', () => {
    const fills = originalTitleFills(
      [{ id: 'paired', seasonNumber: 1, number: 1, tmdbId: 77 }],
      [],
      bySeason({ 1: [{ tmdbId: 77, number: 1, title: 'Flawless' }] }),
      'ru',
    );

    expect(fills).toEqual([
      { id: 'paired', originalTitle: 'Flawless', originalTitleLanguage: 'en' },
    ]);
  });

  it('skips placeholder names from either source', () => {
    const fills = originalTitleFills(
      stored,
      [{ seasonNumber: 3, number: 8, title: 'To Be Announced' }],
      bySeason({ 1: [{ tmdbId: 501, number: 2, title: 'Episode #1.2' }] }),
      'en',
    );

    expect(fills).toEqual([]);
  });

  it('only fills episodes it was given, each at most once', () => {
    const episode = fc.record({
      id: fc.uuid(),
      seasonNumber: fc.integer({ min: 1, max: 5 }),
      number: fc.integer({ min: 1, max: 30 }),
      tmdbId: fc.option(fc.integer({ min: 1, max: 40 }), { nil: null }),
    });
    const tvMazeName = fc.record({
      seasonNumber: fc.integer({ min: 1, max: 5 }),
      number: fc.integer({ min: 1, max: 30 }),
      title: fc.option(fc.string({ maxLength: 20 }), { nil: null }),
    });

    fc.assert(
      fc.property(
        fc.uniqueArray(episode, { selector: (e) => e.id, maxLength: 20 }),
        fc.array(tvMazeName, { maxLength: 20 }),
        englishNames,
        (episodes, tvMaze, english) => {
          const ids = originalTitleFills(episodes, tvMaze, english, 'en').map(({ id }) => id);

          expect(new Set(ids).size).toBe(ids.length);
          expect(ids.every((id) => episodes.some((e) => e.id === id))).toBe(true);
        },
      ),
    );
  });
});

describe('seasonsWithTmdbEpisodes and hasTvMazeEpisodes', () => {
  it('splits episodes by where they came from', () => {
    const episodes: EpisodeMissingOriginalTitle[] = [
      { id: 'a', seasonNumber: 2, number: 1, tmdbId: 9 },
      { id: 'b', seasonNumber: 1, number: 1, tmdbId: 8 },
      { id: 'c', seasonNumber: 2, number: 2, tmdbId: 7 },
    ];

    expect(seasonsWithTmdbEpisodes(episodes)).toEqual([1, 2]);
    expect(hasTvMazeEpisodes(episodes)).toBe(false);
    expect(hasTvMazeEpisodes([{ id: 'd', seasonNumber: 1, number: 1, tmdbId: null }])).toBe(true);
  });
});

describe('hasTmdbEpisodesWithoutOriginal', () => {
  it('is false for a TVMaze-only show and for complete originals', () => {
    expect(hasTmdbEpisodesWithoutOriginal([season(1, [{ number: 1, title: 'Pilot' }])])).toBe(
      false,
    );
    expect(
      hasTmdbEpisodesWithoutOriginal([
        season(1, [{ tmdbId: 5, number: 1, title: 'Пілот', originalTitle: 'Pilot' }]),
      ]),
    ).toBe(false);
    expect(
      hasTmdbEpisodesWithoutOriginal([season(1, [{ tmdbId: 5, number: 1, title: 'Пілот' }])]),
    ).toBe(true);
  });
});

describe('withStoredOriginalTitles', () => {
  it('reuses the stored original by TMDB episode id', () => {
    const [withStored] = withStoredOriginalTitles(
      [
        season(1, [
          { tmdbId: 5, number: 1, title: 'Пілот' },
          { tmdbId: 6, number: 2, title: 'Друга' },
        ]),
      ],
      [
        { tmdbId: 5, originalTitle: 'Pilot', originalTitleLanguage: 'en' },
        { tmdbId: 6, originalTitle: null, originalTitleLanguage: null },
      ],
    );

    expect(withStored.episodes.map((e) => [e.originalTitle, e.originalTitleLanguage])).toEqual([
      ['Pilot', 'en'],
      [undefined, undefined],
    ]);
  });
});

describe('seasonsMissingOriginalTitles', () => {
  const stored: StoredEpisodeOriginal[] = [
    { tmdbId: 7, originalTitle: null, originalTitleLanguage: null },
  ];

  it('asks for English only for aired TMDB episodes that are new or recently aired', () => {
    const missing = seasonsMissingOriginalTitles(
      [
        season(1, [{ number: 1, title: 'TVMaze', airDate: daysAgo(400) }]),
        season(2, [{ tmdbId: 5, number: 1, title: 'Нова', airDate: daysAgo(400) }]),
        season(3, [{ tmdbId: 6, number: 1, title: 'Анонс', airDate: daysAgo(-7) }]),
        season(4, [{ tmdbId: 7, number: 1, title: 'Давня', airDate: daysAgo(400) }]),
        season(5, [{ tmdbId: 7, number: 2, title: 'Свіжа', airDate: daysAgo(3) }]),
        season(6, [{ tmdbId: 8, number: 1, title: 'Без дати', airDate: null }]),
      ],
      stored,
      NOW,
    );

    expect(missing).toEqual([2, 5]);
  });

  it('never asks for a season whose episodes all have an original, came from TVMaze, or have not aired', () => {
    fc.assert(
      fc.property(seasons, storedOriginals, (input, stored) => {
        const missing = seasonsMissingOriginalTitles(input, stored, NOW);
        const storedIds = new Set(stored.map(({ tmdbId }) => tmdbId));
        for (const number of missing) {
          const candidates = input
            .filter((s) => s.number === number)
            .flatMap((s) => s.episodes)
            .filter(
              (e) =>
                e.tmdbId !== undefined &&
                !e.originalTitle &&
                e.airDate &&
                e.airDate.getTime() <= NOW &&
                (!storedIds.has(e.tmdbId) ||
                  e.airDate.getTime() >= NOW - ENGLISH_EPISODE_NAME_RETRY_DAYS * MS_PER_DAY),
            );
          expect(candidates.length).toBeGreaterThan(0);
        }
      }),
    );
  });
});

describe('withEnglishOriginalTitles', () => {
  it('adds the English name to TMDB episodes that have no original yet', () => {
    const [merged] = withEnglishOriginalTitles(
      [
        season(1, [
          { tmdbId: 11, number: 1, title: 'Пілот' },
          { tmdbId: 12, number: 2, title: 'Друга', originalTitle: 'Kept' },
          { number: 3, title: 'TVMaze' },
        ]),
      ],
      bySeason({
        1: [
          { tmdbId: 11, number: 1, title: 'Pilot' },
          { tmdbId: 12, number: 2, title: 'Second' },
        ],
      }),
    );

    expect(merged.episodes.map((e) => e.originalTitle)).toEqual(['Pilot', 'Kept', undefined]);
    expect(merged.episodes[0].originalTitleLanguage).toBe('en');
  });

  it('never overwrites an existing original and never touches TVMaze episodes', () => {
    fc.assert(
      fc.property(seasons, englishNames, (input, english) => {
        const merged = withEnglishOriginalTitles(input, english);
        merged.forEach((s, i) =>
          s.episodes.forEach((episode, j) => {
            const before = input[i].episodes[j];
            const isKept = Boolean(before.originalTitle) || before.tmdbId === undefined;
            expect(isKept ? episode.originalTitle : before.originalTitle).toBe(
              before.originalTitle,
            );
            expect(episode.title).toBe(before.title);
          }),
        );
      }),
    );
  });
});

describe('withSourceTitleLanguage', () => {
  it('labels source names with the show language and leaves labelled or empty ones alone', () => {
    const [labelled] = withSourceTitleLanguage(
      [
        season(1, [
          { number: 1, title: 'Пілот', originalTitle: 'Pilot' },
          { number: 2, title: 'Друга', originalTitle: 'Second', originalTitleLanguage: 'en' },
          { number: 3, title: 'Третя' },
        ]),
      ],
      'fr',
    );

    expect(labelled.episodes.map((e) => e.originalTitleLanguage)).toEqual(['fr', 'en', undefined]);
  });

  it('gives every named episode a language and changes nothing else', () => {
    fc.assert(
      fc.property(
        seasons,
        fc.option(fc.constantFrom('en', 'ja', 'fr'), { nil: null }),
        (input, language) => {
          const labelled = withSourceTitleLanguage(input, language);
          labelled.forEach((s, i) =>
            s.episodes.forEach((episode, j) => {
              const before = input[i].episodes[j];
              expect(episode).toEqual(
                before.originalTitle
                  ? {
                      ...before,
                      originalTitleLanguage: sourceNameLanguage(before.originalTitle, language),
                    }
                  : before,
              );
            }),
          );
        },
      ),
    );
  });
});

describe('isTvMazeNameMatch', () => {
  const aired = (year: number): { airDate: Date }[] => [
    { airDate: utcDateFromDayId(`${year}0401`) },
  ];

  it('accepts a name match within one year of the first air date', () => {
    expect(isTvMazeNameMatch(2019, aired(2020))).toBe(true);
    expect(isTvMazeNameMatch(2019, aired(2021))).toBe(false);
  });

  it('rejects a match it cannot verify', () => {
    expect(isTvMazeNameMatch(null, aired(2020))).toBe(false);
    expect(isTvMazeNameMatch(2019, [{ airDate: null }])).toBe(false);
  });
});
