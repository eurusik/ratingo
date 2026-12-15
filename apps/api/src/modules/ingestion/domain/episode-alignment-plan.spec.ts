import { PairMethod } from './constants/episode-alignment.constants';
import {
  nextPairs,
  showEpisodeAlignment,
  tmdbEpisodesAfterLastPair,
} from './episode-alignment-plan';
import { type EpisodePairRecord } from './models/episode-alignment.model';
import { EPISODE_ALIGNMENT_VERSION } from './constants/episode-alignment.constants';
import { type NormalizedEpisode } from './models/normalized-media.model';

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

const tmdb = (tmdbId: number, number: number): NormalizedEpisode => ({
  tmdbId,
  number,
  title: `Серія ${number}`,
});

describe('nextPairs', () => {
  it('persists a first alignment', () => {
    const aligned = [record(1, 1, 11)];

    expect(nextPairs({ stored: null, aligned, realign: false })).toEqual({
      records: aligned,
      changedEpisodes: new Set(),
      persistable: true,
    });
  });

  it('holds back episodes whose twin changed and does not persist', () => {
    const next = nextPairs({
      stored: [record(1, 1, 11), record(1, 2, 12)],
      aligned: [record(1, 1, 11), record(1, 2, 13), record(1, 3, 14)],
      realign: false,
    });

    expect(next.persistable).toBe(false);
    expect([...next.changedEpisodes]).toEqual(['1:2']);
    expect(next.records.map(({ number }) => number)).toEqual([1, 3]);
  });

  it('takes the new pairs as they are when realigning', () => {
    const aligned = [record(1, 2, 13)];

    expect(nextPairs({ stored: [record(1, 2, 12)], aligned, realign: true })).toMatchObject({
      records: aligned,
      persistable: true,
    });
  });
});

describe('showEpisodeAlignment', () => {
  it('stamps the fingerprints and coverage with the current version', () => {
    expect(
      showEpisodeAlignment(
        { oursFingerprint: 'ours', tmdbFingerprints: { '1': 'x' } },
        { aired: 3, paired: 2 },
      ),
    ).toEqual({
      oursFingerprint: 'ours',
      tmdbFingerprints: { '1': 'x' },
      version: EPISODE_ALIGNMENT_VERSION,
      aired: 3,
      paired: 2,
    });
  });
});

describe('tmdbEpisodesAfterLastPair', () => {
  const localized = new Map([[1, [tmdb(11, 1), tmdb(12, 2), tmdb(13, 3), tmdb(14, 4)]]]);

  it('offers the TMDB episodes after the last pair when numbering is in step', () => {
    const tails = tmdbEpisodesAfterLastPair([record(1, 1, 11), record(1, 2, 12)], localized);

    expect(tails.get(1)?.map(({ number }) => number)).toEqual([3, 4]);
  });

  it('offers nothing after merged segments, where TMDB numbers run ahead of ours', () => {
    const tails = tmdbEpisodesAfterLastPair(
      [record(1, 1, 11, { tmdbNumber: 1 }), record(1, 1, 12, { tmdbNumber: 2, part: 1 })],
      localized,
    );

    expect(tails.size).toBe(0);
  });

  it('offers nothing when TMDB splits seasons differently', () => {
    const tails = tmdbEpisodesAfterLastPair(
      [record(2, 1, 12, { tmdbSeason: 1, tmdbNumber: 2 })],
      localized,
    );

    expect(tails.size).toBe(0);
  });
});
