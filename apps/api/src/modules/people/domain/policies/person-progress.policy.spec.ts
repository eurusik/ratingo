import * as fc from 'fast-check';

import { MediaType } from '@/common/enums/media-type.enum';

import { CREDIT_GROUP, CREDIT_GROUP_VALUES } from '../constants/credit-group';
import { LIBRARY_STATE, type LibraryState } from '../constants/person-library.constants';
import { type CatalogTitle, type PersonLibraryCredit } from '../entities/person-library';
import { libraryCredit } from '../testing/person-library-fixtures.testing';

import {
  computeGroupProgress,
  computePersonProgress,
  mainGroupOf,
  pickNextToWatch,
} from './person-progress.policy';

const TODAY = '2026-12-09';

const notInCatalog = (
  titleTmdbId: number,
  state: LibraryState | null = null,
): PersonLibraryCredit => libraryCredit({ titleTmdbId, catalogTitle: null, state });

describe('computeGroupProgress', () => {
  it('counts a completed movie as seen and a watching show as in progress', () => {
    const groups = computeGroupProgress([
      libraryCredit({ titleTmdbId: 1, state: LIBRARY_STATE.COMPLETED }),
      libraryCredit({ titleTmdbId: 2, mediaType: MediaType.SHOW, state: LIBRARY_STATE.WATCHING }),
    ]);

    expect(groups).toEqual([
      { group: CREDIT_GROUP.ACTING, seen: 1, inProgress: 1, total: 2, inCatalog: 2 },
    ]);
  });

  it('counts completed and caught_up shows as seen but only completed movies', () => {
    const groups = computeGroupProgress([
      libraryCredit({ titleTmdbId: 1, mediaType: MediaType.SHOW, state: LIBRARY_STATE.CAUGHT_UP }),
      libraryCredit({ titleTmdbId: 2, mediaType: MediaType.SHOW, state: LIBRARY_STATE.COMPLETED }),
      libraryCredit({ titleTmdbId: 3, mediaType: MediaType.MOVIE, state: LIBRARY_STATE.CAUGHT_UP }),
      libraryCredit({ titleTmdbId: 4, state: LIBRARY_STATE.PLANNED }),
    ]);

    expect(groups[0]).toMatchObject({ seen: 2, inProgress: 0, total: 4, inCatalog: 4 });
  });

  it('keeps titles outside the catalog in total but never in seen or inCatalog', () => {
    const groups = computeGroupProgress([
      libraryCredit({ titleTmdbId: 1, state: LIBRARY_STATE.COMPLETED }),
      notInCatalog(2, LIBRARY_STATE.COMPLETED),
      notInCatalog(3),
    ]);

    expect(groups).toEqual([
      { group: CREDIT_GROUP.ACTING, seen: 1, inProgress: 0, total: 3, inCatalog: 1 },
    ]);
  });

  it('counts a title in every group it belongs to and omits empty groups', () => {
    const groups = computeGroupProgress([
      libraryCredit({
        titleTmdbId: 1,
        creditGroups: [CREDIT_GROUP.DIRECTING, CREDIT_GROUP.WRITING],
        state: LIBRARY_STATE.COMPLETED,
      }),
    ]);

    expect(groups.map((progress) => [progress.group, progress.seen])).toEqual([
      [CREDIT_GROUP.DIRECTING, 1],
      [CREDIT_GROUP.WRITING, 1],
    ]);
  });

  it('returns no groups for a person without credits', () => {
    expect(computeGroupProgress([])).toEqual([]);
  });
});

describe('mainGroupOf', () => {
  const groups = computeGroupProgress([
    libraryCredit({ titleTmdbId: 1, creditGroups: [CREDIT_GROUP.ACTING] }),
    libraryCredit({ titleTmdbId: 2, creditGroups: [CREDIT_GROUP.DIRECTING] }),
    libraryCredit({ titleTmdbId: 3, creditGroups: [CREDIT_GROUP.DIRECTING] }),
  ]);

  it('uses the known-for department when the person has credits in it', () => {
    expect(mainGroupOf(groups, 'Acting')).toBe(CREDIT_GROUP.ACTING);
  });

  it('falls back to the largest group when the department has no credits', () => {
    expect(mainGroupOf(groups, 'Writing')).toBe(CREDIT_GROUP.DIRECTING);
    expect(mainGroupOf(groups, null)).toBe(CREDIT_GROUP.DIRECTING);
  });

  it('is null without any group', () => {
    expect(mainGroupOf([], 'Acting')).toBeNull();
  });
});

describe('pickNextToWatch', () => {
  it('picks the best-ranked unseen released catalog title of the main group', () => {
    const next = pickNextToWatch(
      [
        libraryCredit({ titleTmdbId: 1, knownForRank: 3 }),
        libraryCredit({ titleTmdbId: 2, knownForRank: 1, state: LIBRARY_STATE.COMPLETED }),
        libraryCredit({ titleTmdbId: 3, knownForRank: 2 }),
        libraryCredit({ titleTmdbId: 4, knownForRank: null, popularity: 99 }),
      ],
      CREDIT_GROUP.ACTING,
      TODAY,
    );

    expect(next?.titleTmdbId).toBe(3);
  });

  it('skips a catalog title the active policy marks ineligible and picks the next one', () => {
    const next = pickNextToWatch(
      [
        libraryCredit({ titleTmdbId: 1, knownForRank: 1, isEligible: false }),
        libraryCredit({ titleTmdbId: 2, knownForRank: 2 }),
      ],
      CREDIT_GROUP.ACTING,
      TODAY,
    );

    expect(next?.titleTmdbId).toBe(2);
  });

  it('returns nothing when every candidate is ineligible', () => {
    expect(
      pickNextToWatch(
        [libraryCredit({ titleTmdbId: 1, isEligible: false })],
        CREDIT_GROUP.ACTING,
        TODAY,
      ),
    ).toBeNull();
  });

  it('keeps an ineligible catalog title in inCatalog', () => {
    expect(
      computeGroupProgress([libraryCredit({ titleTmdbId: 1, isEligible: false })])[0],
    ).toMatchObject({ total: 1, inCatalog: 1 });
  });

  it('orders unranked titles by popularity then by key', () => {
    const next = pickNextToWatch(
      [
        libraryCredit({ titleTmdbId: 5, popularity: 1 }),
        libraryCredit({ titleTmdbId: 6, popularity: 9 }),
        libraryCredit({ titleTmdbId: 7, popularity: null }),
      ],
      CREDIT_GROUP.ACTING,
      TODAY,
    );

    expect(next?.titleTmdbId).toBe(6);
  });

  it('skips unreleased, undated, dropped, not-in-catalog and other-group titles', () => {
    const catalogTitle = (releaseDate: string | null): CatalogTitle => ({
      mediaItemId: 'm',
      title: 't',
      slug: 's',
      posterPath: null,
      releaseDate,
    });
    const next = pickNextToWatch(
      [
        libraryCredit({ titleTmdbId: 1, catalogTitle: catalogTitle('2027-01-01') }),
        libraryCredit({ titleTmdbId: 2, catalogTitle: catalogTitle(null) }),
        libraryCredit({ titleTmdbId: 3, state: LIBRARY_STATE.DROPPED }),
        notInCatalog(4),
        libraryCredit({ titleTmdbId: 5, creditGroups: [CREDIT_GROUP.DIRECTING] }),
      ],
      CREDIT_GROUP.ACTING,
      TODAY,
    );

    expect(next).toBeNull();
  });

  it('treats a title released today as released and a watching title as unseen', () => {
    const next = pickNextToWatch(
      [
        libraryCredit({
          titleTmdbId: 1,
          state: LIBRARY_STATE.WATCHING,
          catalogTitle: {
            mediaItemId: 'm',
            title: 't',
            slug: 's',
            posterPath: null,
            releaseDate: TODAY,
          },
        }),
      ],
      CREDIT_GROUP.ACTING,
      TODAY,
    );

    expect(next).toMatchObject({ titleTmdbId: 1, releaseDate: TODAY });
  });

  it('returns null without a main group', () => {
    expect(pickNextToWatch([libraryCredit()], null, TODAY)).toBeNull();
  });
});

describe('computePersonProgress', () => {
  it('combines group progress with next to watch for the known-for department', () => {
    const progress = computePersonProgress(
      [
        libraryCredit({ titleTmdbId: 1, state: LIBRARY_STATE.COMPLETED }),
        libraryCredit({
          titleTmdbId: 2,
          mediaType: MediaType.SHOW,
          state: LIBRARY_STATE.CAUGHT_UP,
        }),
        libraryCredit({ titleTmdbId: 3, mediaType: MediaType.SHOW, state: LIBRARY_STATE.WATCHING }),
        notInCatalog(4),
      ],
      'Acting',
      TODAY,
    );

    expect(progress.groups).toEqual([
      { group: CREDIT_GROUP.ACTING, seen: 2, inProgress: 1, total: 4, inCatalog: 3 },
    ]);
    expect(progress.nextToWatch?.titleTmdbId).toBe(3);
  });
});

describe('computeGroupProgress - properties', () => {
  const creditArb = fc.record({
    titleTmdbId: fc.integer({ min: 1, max: 500 }),
    mediaType: fc.constantFrom(MediaType.MOVIE, MediaType.SHOW),
    creditGroups: fc.uniqueArray(fc.constantFrom(...CREDIT_GROUP_VALUES), {
      minLength: 1,
      maxLength: 4,
    }),
    state: fc.constantFrom<LibraryState | null>(null, ...Object.values(LIBRARY_STATE)),
    inCatalog: fc.boolean(),
  });

  it('keeps seen and inProgress within inCatalog and inCatalog within total', () => {
    fc.assert(
      fc.property(fc.array(creditArb, { maxLength: 40 }), (raw) => {
        const credits = raw.map(({ inCatalog, ...rest }) =>
          inCatalog ? libraryCredit(rest) : libraryCredit({ ...rest, catalogTitle: null }),
        );
        return computeGroupProgress(credits).every(
          (group) =>
            group.seen + group.inProgress <= group.inCatalog && group.inCatalog <= group.total,
        );
      }),
    );
  });
});
