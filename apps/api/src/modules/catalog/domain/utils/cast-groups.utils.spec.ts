import { castCredit } from '../testing/title-credits-fixtures.testing';

import { groupMovieCast, groupShowCast } from './cast-groups.utils';

describe('groupMovieCast', () => {
  it('merges the roles of one person and keeps the first ten by billing as main', () => {
    const cast = [
      castCredit({ tmdbId: 1, position: 0, billingOrder: 0, characters: ['Tyler Durden'] }),
      castCredit({ tmdbId: 2, position: 1, billingOrder: null, characters: ['Waiter'] }),
      castCredit({ tmdbId: 1, position: 2, billingOrder: 15, characters: ['Narrator'] }),
      ...Array.from({ length: 10 }, (_, i) =>
        castCredit({ tmdbId: 10 + i, position: 3 + i, billingOrder: 1 + i }),
      ),
    ];

    const { main, other } = groupMovieCast(cast);

    expect(main[0]).toMatchObject({ tmdbId: 1, character: 'Tyler Durden / Narrator' });
    expect(main.map((entry) => entry.tmdbId)).toEqual([1, 10, 11, 12, 13, 14, 15, 16, 17, 18]);
    expect(other.map((entry) => entry.tmdbId)).toEqual([19, 2]);
    expect(other[1].character).toBe('Waiter');
  });

  it('gives no character when TMDB has none', () => {
    expect(groupMovieCast([castCredit({ characters: [] })]).main[0].character).toBeNull();
  });
});

describe('groupShowCast', () => {
  it('splits by share of the show episodes', () => {
    const cast = [
      castCredit({ tmdbId: 1, position: 0, billingOrder: 0, episodeCount: 62 }),
      castCredit({ tmdbId: 2, position: 1, billingOrder: 1, episodeCount: 31 }),
      castCredit({ tmdbId: 3, position: 2, billingOrder: 2, episodeCount: 6 }),
      castCredit({ tmdbId: 4, position: 3, billingOrder: 3, episodeCount: 12 }),
      castCredit({ tmdbId: 5, position: 4, billingOrder: 4, episodeCount: 4 }),
      castCredit({ tmdbId: 6, position: 5, billingOrder: 5, episodeCount: null }),
    ];

    const groups = groupShowCast(cast, 62);

    expect(groups.mainByBilling).toBe(false);
    expect(groups.main.map((entry) => entry.tmdbId)).toEqual([1, 2]);
    expect(groups.recurring.map((entry) => entry.tmdbId)).toEqual([4, 3]);
    expect(groups.guest.map((entry) => entry.tmdbId)).toEqual([5, 6]);
  });

  it('takes the first eight by billing as main for an anthology', () => {
    const cast = Array.from({ length: 12 }, (_, i) =>
      castCredit({ tmdbId: i + 1, position: i, billingOrder: 11 - i, episodeCount: 1 }),
    );

    const groups = groupShowCast(cast, 40);

    expect(groups.mainByBilling).toBe(true);
    expect(groups.main.map((entry) => entry.tmdbId)).toEqual([12, 11, 10, 9, 8, 7, 6, 5]);
    expect(groups.guest).toHaveLength(4);
  });

  it('uses the largest episode count when the show total is unknown', () => {
    const cast = [
      castCredit({ tmdbId: 1, position: 0, episodeCount: 20 }),
      castCredit({ tmdbId: 2, position: 1, episodeCount: 10 }),
      castCredit({ tmdbId: 3, position: 2, episodeCount: 9 }),
    ];

    expect(groupShowCast(cast, null).main.map((entry) => entry.tmdbId)).toEqual([1, 2]);
  });

  it('keeps a cast without episode counts as main by billing', () => {
    const cast = Array.from({ length: 10 }, (_, i) =>
      castCredit({ tmdbId: i + 1, position: i, billingOrder: i, episodeCount: null }),
    );

    const groups = groupShowCast(cast, 228);

    expect(groups.mainByBilling).toBe(false);
    expect(groups.main).toHaveLength(10);
    expect(groups.guest).toEqual([]);
  });

  it('returns empty groups for an empty cast', () => {
    expect(groupShowCast([], 10)).toEqual({
      main: [],
      recurring: [],
      guest: [],
      mainByBilling: false,
    });
  });
});
