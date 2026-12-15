import { EPISODE_ALIGNMENT_VERSION } from './constants/episode-alignment.constants';
import fc from 'fast-check';

import { utcDateFromDayId } from '@/common/utils/date.util';

import {
  isAlignmentCurrent,
  isTmdbAlignmentCurrent,
  isUnalignedMarker,
  oursFingerprint,
  tmdbSeasonFingerprints,
  UNALIGNED_FINGERPRINT,
} from './episode-alignment-fingerprint';
import { type NormalizedEpisode } from './models/normalized-media.model';

const day = utcDateFromDayId;

const tmdb = (tmdbId: number, number: number): NormalizedEpisode => ({
  tmdbId,
  number,
  title: `Серія ${number}`,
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
      version: EPISODE_ALIGNMENT_VERSION,
      aired: 1,
      paired: 1,
    };

    expect(isAlignmentCurrent(stored, 'ours', tmdbFingerprints)).toBe(true);
    expect(isAlignmentCurrent(stored, 'other', tmdbFingerprints)).toBe(false);
    expect(
      isAlignmentCurrent(
        { ...stored, version: EPISODE_ALIGNMENT_VERSION - 1 },
        'ours',
        tmdbFingerprints,
      ),
    ).toBe(false);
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
    expect(isTmdbAlignmentCurrent(stored, tmdbFingerprints)).toBe(true);
    expect(isTmdbAlignmentCurrent({ ...stored, oursFingerprint: 'other' }, tmdbFingerprints)).toBe(
      true,
    );
    expect(isUnalignedMarker({ ...stored, oursFingerprint: UNALIGNED_FINGERPRINT })).toBe(true);
    expect(isUnalignedMarker(stored)).toBe(false);
  });
});
