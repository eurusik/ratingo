import { utcDateFromDayId } from '@/common/utils/date.util';

import { PairMethod } from './constants/episode-alignment.constants';
import { alignableStoredEpisodes } from './alignable-episodes';
import {
  alignmentCoverage,
  changedEpisodeKeys,
  coverageRatio,
  pairRecordsOf,
  recordsByEpisode,
} from './episode-pair-records';
import {
  type AlignableEpisode,
  type AlignableTmdbEpisode,
  type EpisodePairRecord,
} from './models/episode-alignment.model';
import { type StoredEpisode } from './models/episode-details.model';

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

describe('pairRecordsOf', () => {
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

  it('writes one record per TMDB segment and per two-part episode', () => {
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
});

describe('recordsByEpisode', () => {
  it('groups records by episode and orders them by part', () => {
    const byEpisode = recordsByEpisode([
      record(1, 1, 12, { part: 1 }),
      record(1, 2, 20),
      record(1, 1, 11, { part: 0 }),
    ]);

    expect([...byEpisode.keys()]).toEqual(['1:1', '1:2']);
    expect(byEpisode.get('1:1')?.map(({ tmdbEpisodeId }) => tmdbEpisodeId)).toEqual([11, 12]);
  });
});

describe('changedEpisodeKeys', () => {
  it('finds the episodes whose twin changed or disappeared', () => {
    expect([
      ...changedEpisodeKeys(
        [record(1, 1, 11), record(1, 2, 12), record(1, 3, 13)],
        [record(1, 1, 11), record(1, 2, 14)],
      ),
    ]).toEqual(['1:2', '1:3']);
  });

  it('ignores episodes that only appear in the new pairs', () => {
    expect(changedEpisodeKeys([record(1, 1, 11)], [record(1, 1, 11), record(1, 2, 12)]).size).toBe(
      0,
    );
  });
});

describe('alignmentCoverage', () => {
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
});

describe('coverageRatio', () => {
  it('divides paired by aired episodes', () => {
    expect(coverageRatio({ aired: 4, paired: 3 })).toBe(0.75);
  });

  it('is null when nothing has aired', () => {
    expect(coverageRatio({ aired: 0, paired: 0 })).toBeNull();
  });
});
