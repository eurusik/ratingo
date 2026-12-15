import fc from 'fast-check';

import { utcDateFromDayId } from '@/common/utils/date.util';

import { PairMethod } from './constants/episode-alignment.constants';
import {
  isAlignmentCurrent,
  oursFingerprint,
  tmdbSeasonFingerprints,
} from './episode-alignment-fingerprint';
import { alignedTmdbTails, nextPairs, twinsForStoredEpisodes } from './episode-alignment-plan';
import {
  alignableStoredEpisodes,
  alignableTvMazeTexts,
  alignmentCoverage,
  changedEpisodeKeys,
  pairRecordsOf,
  twinsByEpisode,
} from './episode-pair-records';
import {
  type AlignableEpisode,
  type AlignableTmdbEpisode,
  type EpisodePairRecord,
} from './models/episode-alignment.model';
import { type StoredEpisode } from './models/episode-details.model';
import { type NormalizedEpisode } from './models/normalized-media.model';

const day = utcDateFromDayId;

const record = (
  seasonNumber: number,
  number: number,
  tmdbEpisodeId: number,
  details: Partial<EpisodePairRecord> = {},
): EpisodePairRecord => ({
  seasonNumber,
  number,
  tmdbEpisodeId,
  tmdbSeason: seasonNumber,
  tmdbNumber: number,
  part: 0,
  method: PairMethod.DATE_TITLE,
  confidence: 0.9,
  ...details,
});

const tmdb = (
  tmdbId: number,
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

describe('pair records', () => {
  it('writes one record per TMDB segment and per two-part episode', () => {
    const ours = (season: number, number: number): AlignableEpisode => ({
      season,
      number,
      titles: [],
      airDate: null,
      runtime: null,
    });
    const theirs = (tmdbEpisodeId: number, number: number): AlignableTmdbEpisode => ({
      ...ours(1, number),
      tmdbEpisodeId,
    });

    const records = pairRecordsOf([
      {
        ours: [ours(1, 1)],
        tmdb: [theirs(11, 1), theirs(12, 2)],
        method: PairMethod.SEGMENTS,
        confidence: 0.9,
      },
      {
        ours: [ours(1, 2), ours(1, 3)],
        tmdb: [theirs(13, 3)],
        method: PairMethod.TWO_PART,
        confidence: 0.8,
      },
    ]);

    expect(records.map(({ number, tmdbEpisodeId, part }) => [number, tmdbEpisodeId, part])).toEqual(
      [
        [1, 11, 0],
        [1, 12, 1],
        [2, 13, 0],
        [3, 13, 0],
      ],
    );
  });

  it('builds one twin from TMDB segments in part order and skips pairs TMDB no longer lists', () => {
    const twins = twinsByEpisode(
      [record(1, 1, 12, { part: 1 }), record(1, 1, 11, { part: 0 }), record(1, 2, 99)],
      new Map([
        [
          1,
          [
            tmdb(11, 1, { title: 'Фрукти', runtime: 12, stillPath: '/a.jpg' }),
            tmdb(12, 2, { title: 'Велосипед', runtime: 12 }),
          ],
        ],
      ]),
    );

    expect([...twins.keys()]).toEqual(['1:1']);
    expect(twins.get('1:1')).toMatchObject({
      title: 'Фрукти / Велосипед',
      runtime: 24,
      stillPath: '/a.jpg',
    });
  });

  it('finds the episodes whose twin changed or disappeared', () => {
    expect([
      ...changedEpisodeKeys(
        [record(1, 1, 11), record(1, 2, 12), record(1, 3, 13)],
        [record(1, 1, 11), record(1, 2, 14)],
      ),
    ]).toEqual(['1:2', '1:3']);
  });

  it('counts coverage over aired episodes only', () => {
    const ours = alignableStoredEpisodes([
      stored(1, 1),
      stored(1, 2),
      stored(1, 3, { airDate: day('20300101') }),
      stored(1, 4, { airDate: null }),
    ]);

    expect(
      alignmentCoverage(ours, [record(1, 1, 11), record(1, 3, 13)], day('20261215').getTime()),
    ).toEqual({ aired: 2, paired: 1 });
  });

  it('aligns stored episodes that came from TVMaze only, by their TVMaze titles when known', () => {
    const ours = alignableTvMazeTexts(
      [stored(1, 1, { title: 'Пілот' }), stored(1, 2), stored(1, 3, { tmdbId: 7 })],
      [{ seasonNumber: 1, number: 1, title: 'Pilot' }],
    );

    expect(ours.map(({ number, titles }) => [number, titles])).toEqual([
      [1, ['Pilot']],
      [2, ['Episode title 2']],
    ]);
  });
});

describe('nextPairs', () => {
  it('saves a first alignment', () => {
    const aligned = [record(1, 1, 11)];

    expect(nextPairs({ stored: null, aligned, realign: false })).toEqual({
      records: aligned,
      changed: new Set(),
      save: true,
    });
  });

  it('holds back episodes whose twin changed and does not save', () => {
    const next = nextPairs({
      stored: [record(1, 1, 11), record(1, 2, 12)],
      aligned: [record(1, 1, 11), record(1, 2, 13), record(1, 3, 14)],
      realign: false,
    });

    expect(next.save).toBe(false);
    expect([...next.changed]).toEqual(['1:2']);
    expect(next.records.map(({ number }) => number)).toEqual([1, 3]);
  });

  it('takes the new pairs as they are when realigning', () => {
    const aligned = [record(1, 2, 13)];

    expect(nextPairs({ stored: [record(1, 2, 12)], aligned, realign: true })).toMatchObject({
      records: aligned,
      save: true,
    });
  });
});

describe('alignedTmdbTails', () => {
  const localized = new Map([[1, [tmdb(11, 1), tmdb(12, 2), tmdb(13, 3), tmdb(14, 4)]]]);

  it('offers the TMDB episodes after the last pair when numbering is in step', () => {
    const tails = alignedTmdbTails([record(1, 1, 11), record(1, 2, 12)], localized);

    expect(tails.get(1)?.map(({ number }) => number)).toEqual([3, 4]);
  });

  it('offers nothing after merged segments, where TMDB numbers run ahead of ours', () => {
    const tails = alignedTmdbTails(
      [record(1, 1, 11, { tmdbNumber: 1 }), record(1, 1, 12, { tmdbNumber: 2, part: 1 })],
      localized,
    );

    expect(tails.size).toBe(0);
  });

  it('offers nothing when TMDB splits seasons differently', () => {
    const tails = alignedTmdbTails([record(2, 1, 12, { tmdbSeason: 1, tmdbNumber: 2 })], localized);

    expect(tails.size).toBe(0);
  });
});

describe('twinsForStoredEpisodes', () => {
  it('pairs TMDB-sourced episodes by their own TMDB id', () => {
    const twins = twinsForStoredEpisodes(
      [stored(1, 1), stored(1, 5, { tmdbId: 15 })],
      [record(1, 1, 11)],
      new Map([[1, [tmdb(11, 1), tmdb(15, 5, { title: 'Хвіст' })]]]),
    );

    expect([...twins].map(([key, { title }]) => [key, title])).toEqual([
      ['1:1', 'Серія 1'],
      ['1:5', 'Хвіст'],
    ]);
  });
});

describe('alignment fingerprints', () => {
  const episodes = fc.uniqueArray(
    fc.record({
      season: fc.integer({ min: 1, max: 5 }),
      number: fc.integer({ min: 1, max: 30 }),
      airDate: fc.option(
        fc.date({ min: day('19900101'), max: day('20301231'), noInvalidDate: true }),
        {
          nil: null,
        },
      ),
    }),
    { selector: ({ season, number }) => `${season}:${number}`, maxLength: 40 },
  );

  it('does not depend on episode order or specials', () => {
    fc.assert(
      fc.property(episodes, (list) => {
        const shuffled = [...list].reverse();
        const withSpecial = [...list, { season: 0, number: 1, airDate: null }];
        return (
          oursFingerprint(list) === oursFingerprint(shuffled) &&
          oursFingerprint(list) === oursFingerprint(withSpecial)
        );
      }),
    );
  });

  it('changes when an episode is added or moves to another day', () => {
    const base = [{ season: 1, number: 1, airDate: day('20200101') }];

    expect(oursFingerprint(base)).not.toBe(
      oursFingerprint([...base, { season: 1, number: 2, airDate: null }]),
    );
    expect(oursFingerprint(base)).not.toBe(
      oursFingerprint([{ season: 1, number: 1, airDate: day('20200102') }]),
    );
  });

  it('is current only for the same version, our list and every TMDB season', () => {
    const tmdbFingerprints = tmdbSeasonFingerprints(new Map([[1, [tmdb(11, 1)]]]));
    const stored = {
      oursFingerprint: 'ours',
      tmdbFingerprints,
      version: 1,
      aired: 1,
      paired: 1,
    };

    expect(isAlignmentCurrent(stored, 'ours', tmdbFingerprints)).toBe(true);
    expect(isAlignmentCurrent(stored, 'other', tmdbFingerprints)).toBe(false);
    expect(isAlignmentCurrent({ ...stored, version: 0 }, 'ours', tmdbFingerprints)).toBe(false);
    expect(
      isAlignmentCurrent(
        stored,
        'ours',
        tmdbSeasonFingerprints(
          new Map([
            [1, [tmdb(11, 1)]],
            [2, [tmdb(21, 1)]],
          ]),
        ),
      ),
    ).toBe(false);
    expect(isAlignmentCurrent(null, 'ours', tmdbFingerprints)).toBe(false);
  });
});
