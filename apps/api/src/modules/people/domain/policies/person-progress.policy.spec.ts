import * as fc from 'fast-check';

import { MediaType } from '@/common/enums/media-type.enum';

import { CREDIT_GROUP, CREDIT_GROUP_VALUES, type CreditGroup } from '../constants/credit-group';
import { LIBRARY_STATE, type LibraryState } from '../constants/person-library.constants';
import {
  type CatalogTitle,
  type GroupTotals,
  type PersonLibraryCredit,
} from '../entities/person-library';
import { libraryCredit } from '../testing/person-library-fixtures.testing';

import {
  computeGroupProgress,
  computePersonProgress,
  isCountedCredit,
  mainGroupOf,
  mainGroupTotalsOf,
  pickNextToWatch,
} from './person-progress.policy';

const TODAY = '2026-12-09';

const notInCatalog = (
  titleTmdbId: number,
  state: LibraryState | null = null,
): PersonLibraryCredit => libraryCredit({ titleTmdbId, catalogTitle: null, state });

describe('computeGroupProgress', () => {
  it('counts a completed movie as seen and a watching show as in progress', () => {
    const groups = computeGroupProgress(
      [
        libraryCredit({ titleTmdbId: 1, state: LIBRARY_STATE.COMPLETED }),
        libraryCredit({ titleTmdbId: 2, mediaType: MediaType.SHOW, state: LIBRARY_STATE.WATCHING }),
      ],
      TODAY,
    );

    expect(groups).toEqual([
      { group: CREDIT_GROUP.ACTING, seen: 1, inProgress: 1, total: 2, inCatalog: 2 },
    ]);
  });

  it('counts completed and caught_up shows as seen but only completed movies', () => {
    const groups = computeGroupProgress(
      [
        libraryCredit({
          titleTmdbId: 1,
          mediaType: MediaType.SHOW,
          state: LIBRARY_STATE.CAUGHT_UP,
        }),
        libraryCredit({
          titleTmdbId: 2,
          mediaType: MediaType.SHOW,
          state: LIBRARY_STATE.COMPLETED,
        }),
        libraryCredit({
          titleTmdbId: 3,
          mediaType: MediaType.MOVIE,
          state: LIBRARY_STATE.CAUGHT_UP,
        }),
        libraryCredit({ titleTmdbId: 4, state: LIBRARY_STATE.PLANNED }),
      ],
      TODAY,
    );

    expect(groups[0]).toMatchObject({ seen: 2, inProgress: 0, total: 4, inCatalog: 4 });
  });

  it('keeps titles outside the catalog in total but never in seen or inCatalog', () => {
    const groups = computeGroupProgress(
      [
        libraryCredit({ titleTmdbId: 1, state: LIBRARY_STATE.COMPLETED }),
        notInCatalog(2, LIBRARY_STATE.COMPLETED),
        notInCatalog(3),
      ],
      TODAY,
    );

    expect(groups).toEqual([
      { group: CREDIT_GROUP.ACTING, seen: 1, inProgress: 0, total: 3, inCatalog: 1 },
    ]);
  });

  it('counts a title in every group it belongs to and omits empty groups', () => {
    const groups = computeGroupProgress(
      [
        libraryCredit({
          titleTmdbId: 1,
          creditGroups: [CREDIT_GROUP.DIRECTING, CREDIT_GROUP.WRITING],
          state: LIBRARY_STATE.COMPLETED,
        }),
      ],
      TODAY,
    );

    expect(groups.map((progress) => [progress.group, progress.seen])).toEqual([
      [CREDIT_GROUP.DIRECTING, 1],
      [CREDIT_GROUP.WRITING, 1],
    ]);
  });

  it('returns no groups for a person without credits', () => {
    expect(computeGroupProgress([], TODAY)).toEqual([]);
  });
});

describe('computeGroupProgress - which credits count', () => {
  const guestEpisode = (overrides: Partial<PersonLibraryCredit> = {}): PersonLibraryCredit =>
    libraryCredit({
      titleTmdbId: 50,
      mediaType: MediaType.SHOW,
      episodeCount: 1,
      state: LIBRARY_STATE.COMPLETED,
      ...overrides,
    });

  it('leaves a one-episode TV role out of both total and seen', () => {
    const groups = computeGroupProgress([libraryCredit({ titleTmdbId: 1 }), guestEpisode()], TODAY);

    expect(groups).toEqual([
      { group: CREDIT_GROUP.ACTING, seen: 0, inProgress: 0, total: 1, inCatalog: 1 },
    ]);
  });

  it('keeps the creator of a show even when the acting part is one episode', () => {
    const groups = computeGroupProgress(
      [guestEpisode({ creditGroups: [CREDIT_GROUP.ACTING, CREDIT_GROUP.CREATOR] })],
      TODAY,
    );

    expect(groups).toEqual([
      { group: CREDIT_GROUP.CREATOR, seen: 1, inProgress: 0, total: 1, inCatalog: 1 },
    ]);
  });

  it('leaves out uncredited acting but keeps the other roles of that title', () => {
    const groups = computeGroupProgress(
      [
        libraryCredit({
          titleTmdbId: 1,
          creditGroups: [CREDIT_GROUP.ACTING, CREDIT_GROUP.DIRECTING],
          character: 'Man at the bus stop (uncredited)',
        }),
      ],
      TODAY,
    );

    expect(groups.map((progress) => progress.group)).toEqual([CREDIT_GROUP.DIRECTING]);
  });

  it('leaves out future and undated titles, using the catalog date when the credit has none', () => {
    const groups = computeGroupProgress(
      [
        libraryCredit({ titleTmdbId: 1, releaseDate: '2027-03-01' }),
        notInCatalog(2),
        libraryCredit({ titleTmdbId: 3, releaseDate: null, catalogTitle: null }),
        libraryCredit({ titleTmdbId: 4, releaseDate: null }),
      ],
      TODAY,
    );

    expect(groups).toEqual([
      { group: CREDIT_GROUP.ACTING, seen: 0, inProgress: 0, total: 2, inCatalog: 1 },
    ]);
  });

  it('reaches every title once all counted works are seen', () => {
    const groups = computeGroupProgress(
      [
        libraryCredit({ titleTmdbId: 1, state: LIBRARY_STATE.COMPLETED }),
        libraryCredit({
          titleTmdbId: 2,
          mediaType: MediaType.SHOW,
          episodeCount: 40,
          state: LIBRARY_STATE.CAUGHT_UP,
        }),
        guestEpisode({ state: null }),
        libraryCredit({ titleTmdbId: 3, releaseDate: '2027-01-01' }),
      ],
      TODAY,
    );

    expect(groups[0]).toMatchObject({ seen: 2, total: 2 });
  });

  it('starts from the known-for department when only a guest episode was seen', () => {
    const progress = computePersonProgress(
      [
        libraryCredit({ titleTmdbId: 1, creditGroups: [CREDIT_GROUP.ACTING], knownForRank: 1 }),
        guestEpisode({ creditGroups: [CREDIT_GROUP.DIRECTING] }),
      ],
      'Acting',
      TODAY,
    );

    expect(progress.groups.map((group) => [group.group, group.seen])).toEqual([
      [CREDIT_GROUP.ACTING, 0],
    ]);
    expect(progress.mainGroup).toBe(CREDIT_GROUP.ACTING);
    expect(progress.nextToWatch?.titleTmdbId).toBe(1);
  });
});

describe('isCountedCredit', () => {
  it('counts a credit when at least one of its roles counts it', () => {
    const creatorWithGuestSpot = libraryCredit({
      mediaType: MediaType.SHOW,
      episodeCount: 1,
      creditGroups: [CREDIT_GROUP.ACTING, CREDIT_GROUP.CREATOR],
    });

    expect(isCountedCredit(creatorWithGuestSpot, TODAY)).toBe(true);
    expect(
      isCountedCredit({ ...creatorWithGuestSpot, creditGroups: [CREDIT_GROUP.ACTING] }, TODAY),
    ).toBe(false);
    expect(isCountedCredit(libraryCredit({ releaseDate: '2027-01-01' }), TODAY)).toBe(false);
  });
});

describe('mainGroupOf', () => {
  const groups = computeGroupProgress(
    [
      libraryCredit({ titleTmdbId: 1, creditGroups: [CREDIT_GROUP.ACTING] }),
      libraryCredit({ titleTmdbId: 2, creditGroups: [CREDIT_GROUP.DIRECTING] }),
      libraryCredit({ titleTmdbId: 3, creditGroups: [CREDIT_GROUP.DIRECTING] }),
    ],
    TODAY,
  );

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

  it('prefers the group with the most seen titles over the known-for department', () => {
    const seenGroups = computeGroupProgress(
      [
        libraryCredit({ titleTmdbId: 1, creditGroups: [CREDIT_GROUP.ACTING] }),
        libraryCredit({ titleTmdbId: 2, creditGroups: [CREDIT_GROUP.ACTING] }),
        libraryCredit({
          titleTmdbId: 3,
          creditGroups: [CREDIT_GROUP.DIRECTING],
          state: LIBRARY_STATE.COMPLETED,
        }),
      ],
      TODAY,
    );

    expect(mainGroupOf(seenGroups, 'Acting')).toBe(CREDIT_GROUP.DIRECTING);
  });

  it('breaks a tie in seen titles with the known-for department', () => {
    const tied = [
      { group: CREDIT_GROUP.DIRECTING, seen: 2, total: 9 },
      { group: CREDIT_GROUP.ACTING, seen: 2, total: 3 },
      { group: CREDIT_GROUP.WRITING, seen: 1, total: 20 },
    ];

    expect(mainGroupOf(tied, 'Acting')).toBe(CREDIT_GROUP.ACTING);
  });

  it('breaks a tie in seen titles outside the known-for department with the largest group', () => {
    const tied = [
      { group: CREDIT_GROUP.DIRECTING, seen: 2, total: 4 },
      { group: CREDIT_GROUP.WRITING, seen: 2, total: 7 },
      { group: CREDIT_GROUP.ACTING, seen: 0, total: 30 },
    ];

    expect(mainGroupOf(tied, 'Acting')).toBe(CREDIT_GROUP.WRITING);
  });
});

describe('mainGroupTotalsOf', () => {
  const totals = (group: CreditGroup, total: number): GroupTotals => ({
    group,
    seen: 1,
    total,
    inCatalog: 2,
  });

  it('returns the totals of the known-for group', () => {
    const groups = [totals(CREDIT_GROUP.ACTING, 5), totals(CREDIT_GROUP.DIRECTING, 9)];

    expect(mainGroupTotalsOf(groups, 'Acting')).toBe(groups[0]);
  });

  it('falls back to the largest group', () => {
    const groups = [totals(CREDIT_GROUP.ACTING, 5), totals(CREDIT_GROUP.DIRECTING, 9)];

    expect(mainGroupTotalsOf(groups, null)).toBe(groups[1]);
  });

  it('is null without groups', () => {
    expect(mainGroupTotalsOf([], 'Acting')).toBeNull();
  });

  it('always names the group mainGroupOf picks, with that group totals', () => {
    const groupsArb = fc.uniqueArray(fc.constantFrom(...CREDIT_GROUP_VALUES), { maxLength: 4 });
    fc.assert(
      fc.property(
        groupsArb,
        fc.array(fc.integer({ min: 1, max: 30 }), { minLength: 4, maxLength: 4 }),
        fc.constantFrom('Acting', 'Directing', 'Writing', 'Sound', null),
        (groupNames, sizes, department) => {
          const groups = groupNames.map((group, index) => totals(group, sizes[index]));

          const main = mainGroupTotalsOf(groups, department);

          expect(main?.group ?? null).toBe(mainGroupOf(groups, department));
          expect(main === null).toBe(groups.length === 0);
        },
      ),
    );
  });
});

describe('pickNextToWatch', () => {
  it('picks the best-ranked unseen released catalog title of the main group', () => {
    const next = pickNextToWatch(
      [
        libraryCredit({ titleTmdbId: 1, knownForRank: 3 }),
        libraryCredit({ titleTmdbId: 2, knownForRank: 1, state: LIBRARY_STATE.COMPLETED }),
        libraryCredit({ titleTmdbId: 3, knownForRank: 2 }),
        libraryCredit({ titleTmdbId: 4, knownForRank: null, voteCount: 90000, voteAverage: 9 }),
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
      computeGroupProgress([libraryCredit({ titleTmdbId: 1, isEligible: false })], TODAY)[0],
    ).toMatchObject({ total: 1, inCatalog: 1 });
  });

  it('orders unranked titles by the known-for score, rated titles first, then by key', () => {
    const next = pickNextToWatch(
      [
        libraryCredit({ titleTmdbId: 5, voteCount: 10, voteAverage: 6 }),
        libraryCredit({ titleTmdbId: 6, voteCount: 5000, voteAverage: 7.5 }),
        libraryCredit({ titleTmdbId: 7, voteCount: null }),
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

  it('never picks a guest episode, however popular the show', () => {
    const next = pickNextToWatch(
      [
        libraryCredit({
          titleTmdbId: 1,
          mediaType: MediaType.SHOW,
          episodeCount: 1,
          voteCount: 11000,
          voteAverage: 8,
        }),
        libraryCredit({ titleTmdbId: 2, voteCount: 6000, voteAverage: 7.4 }),
      ],
      CREDIT_GROUP.ACTING,
      TODAY,
    );

    expect(next?.titleTmdbId).toBe(2);
  });

  it('prefers a lead movie role over a few episodes of a more popular show', () => {
    const next = pickNextToWatch(
      [
        libraryCredit({
          titleTmdbId: 1,
          mediaType: MediaType.SHOW,
          episodeCount: 3,
          voteCount: 11000,
          voteAverage: 8,
        }),
        libraryCredit({ titleTmdbId: 2, billingOrder: 0, voteCount: 4000, voteAverage: 7 }),
      ],
      CREDIT_GROUP.ACTING,
      TODAY,
    );

    expect(next?.titleTmdbId).toBe(2);
  });

  it('puts a planned title first, ahead of known-for ranks', () => {
    const next = pickNextToWatch(
      [
        libraryCredit({ titleTmdbId: 1, knownForRank: 1 }),
        libraryCredit({ titleTmdbId: 2, knownForRank: null, state: LIBRARY_STATE.PLANNED }),
      ],
      CREDIT_GROUP.ACTING,
      TODAY,
    );

    expect(next?.titleTmdbId).toBe(2);
  });

  it('suggests a title being watched only when nothing else is left', () => {
    const watching = libraryCredit({
      titleTmdbId: 1,
      knownForRank: 1,
      state: LIBRARY_STATE.WATCHING,
    });

    expect(
      pickNextToWatch(
        [watching, libraryCredit({ titleTmdbId: 2, knownForRank: 5 })],
        CREDIT_GROUP.ACTING,
        TODAY,
      )?.titleTmdbId,
    ).toBe(2);
    expect(pickNextToWatch([watching], CREDIT_GROUP.ACTING, TODAY)?.titleTmdbId).toBe(1);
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
    expect(progress.mainGroup).toBe(CREDIT_GROUP.ACTING);
    expect(progress.nextToWatch?.titleTmdbId).toBe(3);
  });

  it('picks next to watch from the most seen group, not the known-for department', () => {
    const progress = computePersonProgress(
      [
        libraryCredit({ titleTmdbId: 1, creditGroups: [CREDIT_GROUP.ACTING], knownForRank: 1 }),
        libraryCredit({
          titleTmdbId: 2,
          creditGroups: [CREDIT_GROUP.DIRECTING],
          state: LIBRARY_STATE.COMPLETED,
        }),
        libraryCredit({ titleTmdbId: 3, creditGroups: [CREDIT_GROUP.DIRECTING] }),
      ],
      'Acting',
      TODAY,
    );

    expect(progress.mainGroup).toBe(CREDIT_GROUP.DIRECTING);
    expect(progress.nextToWatch?.titleTmdbId).toBe(3);
  });

  it('has no main group for a person without credits', () => {
    expect(computePersonProgress([], 'Acting', TODAY)).toEqual({
      groups: [],
      mainGroup: null,
      nextToWatch: null,
    });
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

  it('never counts more seen titles than the total, so the bar never overflows', () => {
    const countedCreditArb = fc.record({
      titleTmdbId: fc.integer({ min: 1, max: 500 }),
      mediaType: fc.constantFrom(MediaType.MOVIE, MediaType.SHOW),
      creditGroups: fc.uniqueArray(fc.constantFrom(...CREDIT_GROUP_VALUES), {
        minLength: 1,
        maxLength: 4,
      }),
      state: fc.constantFrom<LibraryState | null>(null, ...Object.values(LIBRARY_STATE)),
      releaseDate: fc.constantFrom(null, '1999-01-01', TODAY, '2027-01-01'),
      episodeCount: fc.option(fc.integer({ min: 0, max: 50 })),
      character: fc.constantFrom(null, 'Lead', 'Extra (uncredited)'),
    });
    fc.assert(
      fc.property(fc.array(countedCreditArb, { maxLength: 40 }), (raw) => {
        const groups = computeGroupProgress(raw.map(libraryCredit), TODAY);
        return groups.every((group) => group.total > 0 && group.seen <= group.total);
      }),
    );
  });

  it('keeps seen and inProgress within inCatalog and inCatalog within total', () => {
    fc.assert(
      fc.property(fc.array(creditArb, { maxLength: 40 }), (raw) => {
        const credits = raw.map(({ inCatalog, ...rest }) =>
          inCatalog ? libraryCredit(rest) : libraryCredit({ ...rest, catalogTitle: null }),
        );
        return computeGroupProgress(credits, TODAY).every(
          (group) =>
            group.seen + group.inProgress <= group.inCatalog && group.inCatalog <= group.total,
        );
      }),
    );
  });
});
