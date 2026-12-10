import fc from 'fast-check';

import { MediaType } from '@/common/enums/media-type.enum';
import { type FullCastCredit, type FullCrewCredit } from '@/modules/shared/contracts';

import { type TitleCreditsRefreshTarget } from './repositories/title-credits-refresh.repository.interface';
import {
  decideFetchedCredits,
  planTitleCreditsRefresh,
  TITLE_CREDITS_REFRESH_OUTCOME,
} from './title-credits-refresh';

const target: fc.Arbitrary<TitleCreditsRefreshTarget> = fc.record({
  mediaItemId: fc.uuid(),
  tmdbId: fc.integer({ min: 1 }),
  type: fc.constantFrom(MediaType.MOVIE, MediaType.SHOW),
  fullCreditsStored: fc.boolean(),
});

const person = {
  personTmdbId: fc.integer({ min: 1 }),
  name: fc.string({ minLength: 1 }),
  originalName: fc.option(fc.string(), { nil: null }),
  profilePath: fc.option(fc.string(), { nil: null }),
};

const castCredit: fc.Arbitrary<FullCastCredit> = fc.record({
  ...person,
  characters: fc.array(fc.string()),
  billingOrder: fc.option(fc.nat(), { nil: null }),
  episodeCount: fc.option(fc.nat(), { nil: null }),
});

const crewCredit: fc.Arbitrary<FullCrewCredit> = fc.record({
  ...person,
  department: fc.option(fc.string(), { nil: null }),
  job: fc.string({ minLength: 1 }),
  episodeCount: fc.option(fc.nat(), { nil: null }),
});

const kindOf = <T>(credit: fc.Arbitrary<T>): fc.Arbitrary<T[] | null> =>
  fc.option(fc.array(credit, { minLength: 1, maxLength: 5 }), { nil: null });

const NOTHING_COUNTED = { castRows: 0, crewRows: 0 };

describe('planTitleCreditsRefresh', () => {
  it('fetches exactly the ready titles that have no stored credits', () => {
    fc.assert(
      fc.property(target, (title) => {
        expect(planTitleCreditsRefresh(title)).toEqual(
          title.fullCreditsStored
            ? {
                fetch: false,
                result: {
                  outcome: TITLE_CREDITS_REFRESH_OUTCOME.ALREADY_STORED,
                  ...NOTHING_COUNTED,
                },
              }
            : { fetch: true, target: title },
        );
      }),
    );
  });

  it('fetches nothing for a title gone from the catalog', () => {
    expect(planTitleCreditsRefresh(null)).toEqual({
      fetch: false,
      result: { outcome: TITLE_CREDITS_REFRESH_OUTCOME.TITLE_GONE, castRows: 0, crewRows: 0 },
    });
  });
});

describe('decideFetchedCredits', () => {
  it('stores whatever kind TMDB returned and counts its rows', () => {
    fc.assert(
      fc.property(kindOf(castCredit), kindOf(crewCredit), (cast, crew) => {
        const counted = { castRows: cast?.length ?? 0, crewRows: crew?.length ?? 0 };
        expect(decideFetchedCredits({ cast, crew })).toEqual(
          cast !== null || crew !== null
            ? {
                store: true,
                credits: { cast, crew },
                result: { outcome: TITLE_CREDITS_REFRESH_OUTCOME.STORED, ...counted },
              }
            : {
                store: false,
                result: { outcome: TITLE_CREDITS_REFRESH_OUTCOME.NO_CREDITS, ...counted },
              },
        );
      }),
    );
  });

  it('keeps a title TMDB no longer has apart from a title without credits', () => {
    expect(decideFetchedCredits(null)).toEqual({
      store: false,
      result: { outcome: TITLE_CREDITS_REFRESH_OUTCOME.NOT_ON_TMDB, castRows: 0, crewRows: 0 },
    });
  });
});
