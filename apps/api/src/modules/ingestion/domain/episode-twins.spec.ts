import { utcDateFromDayId } from '@/common/utils/date.util';

import { PairMethod } from './constants/episode-alignment.constants';
import {
  combinedSegments,
  tmdbEpisodesById,
  twinsByEpisode,
  twinsForStoredEpisodes,
} from './episode-twins';
import { type EpisodePairRecord } from './models/episode-alignment.model';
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

describe('combinedSegments', () => {
  it('joins titles, sums runtimes and keeps the first still', () => {
    expect(
      combinedSegments([
        tmdb(11, 1, { title: 'Фрукти', runtime: 12, stillPath: '/a.jpg' }),
        tmdb(12, 2, { title: 'Велосипед', runtime: 12 }),
      ]),
    ).toMatchObject({ title: 'Фрукти / Велосипед', runtime: 24, stillPath: '/a.jpg' });
  });

  it('leaves the runtime unknown when a segment has none', () => {
    expect(
      combinedSegments([tmdb(11, 1, { runtime: 12 }), tmdb(12, 2, { runtime: null })]).runtime,
    ).toBeNull();
  });
});

describe('tmdbEpisodesById', () => {
  it('indexes the episodes of every season that have a TMDB id', () => {
    const byId = tmdbEpisodesById(
      new Map([
        [1, [tmdb(11, 1), { number: 2, title: 'Без id' }]],
        [2, [tmdb(21, 1)]],
      ]),
    );

    expect([...byId.keys()]).toEqual([11, 21]);
  });
});

describe('twinsByEpisode', () => {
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

  it('gives no twin to a TMDB-sourced episode TMDB no longer lists', () => {
    const twins = twinsForStoredEpisodes(
      [stored(1, 5, { tmdbId: 15 })],
      [],
      new Map([[1, [tmdb(11, 1)]]]),
    );

    expect(twins.size).toBe(0);
  });
});
