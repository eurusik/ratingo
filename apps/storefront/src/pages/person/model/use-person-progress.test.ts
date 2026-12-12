import type { PersonProgress } from '@/shared/api';
import { creditFixture } from './person-fixtures.testing';
import { ratioBucketOf } from './track-progress';
import { personProgressKey, summarizeProgress } from './use-person-progress';

const PROGRESS: PersonProgress = {
  groups: [
    { group: 'acting', seen: 0, inProgress: 0, total: 22, inCatalog: 20 },
    { group: 'directing', seen: 2, inProgress: 1, total: 5, inCatalog: 5 },
    { group: 'writing', seen: 1, inProgress: 0, total: 3, inCatalog: 3 },
  ],
  mainGroup: 'directing',
  nextToWatch: {
    mediaType: 'movie',
    tmdbId: 181886,
    mediaItemId: 'enemy-id',
    title: 'Ворог',
    slug: 'enemy',
    poster: null,
    releaseDate: '2013-09-08',
  },
};

describe('summarizeProgress', () => {
  it('leads with the main group of the response and names the next title', () => {
    expect(summarizeProgress(PROGRESS)).toEqual({
      state: 'progress',
      main: { group: 'directing', seen: 2, total: 5 },
      others: [{ group: 'writing', seen: 1, total: 3 }],
      next: { slot: 'next', title: 'Ворог', type: 'movie', slug: 'enemy', posterUrl: undefined },
    });
  });

  it('leaves out other groups with nothing seen', () => {
    expect(summarizeProgress(PROGRESS)?.others.map((line) => line.group)).not.toContain('acting');
  });

  it('keeps at most two other groups, the most seen first', () => {
    const others = summarizeProgress({
      groups: [
        { group: 'acting', seen: 5, inProgress: 0, total: 90, inCatalog: 80 },
        { group: 'directing', seen: 1, inProgress: 0, total: 16, inCatalog: 10 },
        { group: 'writing', seen: 2, inProgress: 0, total: 22, inCatalog: 20 },
        { group: 'creator', seen: 3, inProgress: 0, total: 17, inCatalog: 15 },
      ],
      mainGroup: 'acting',
      nextToWatch: null,
    })?.others;

    expect(others?.map((line) => line.group)).toEqual(['creator', 'writing']);
  });

  it('passes the poster thumbnail of the next title', () => {
    const poster = {
      thumb: 't.jpg',
      small: 's.jpg',
      medium: 'm.jpg',
      large: 'l.jpg',
      original: 'o.jpg',
    };
    const next = summarizeProgress({
      ...PROGRESS,
      nextToWatch: { ...PROGRESS.nextToWatch!, poster },
    })?.next;

    expect(next?.posterUrl).toBe('t.jpg');
  });

  it('falls back to the largest group when the response names no main group', () => {
    expect(summarizeProgress({ ...PROGRESS, mainGroup: null })?.main.group).toBe('acting');
  });

  it('has nothing to show without credits', () => {
    expect(summarizeProgress({ groups: [], mainGroup: null, nextToWatch: null })).toBeUndefined();
    expect(
      summarizeProgress({
        groups: [{ group: 'acting', seen: 0, inProgress: 0, total: 0, inCatalog: 0 }],
        mainGroup: 'acting',
        nextToWatch: null,
      }),
    ).toBeUndefined();
  });

  it('offers the next title as a place to start when nothing is seen yet', () => {
    const summary = summarizeProgress({
      ...PROGRESS,
      groups: [{ group: 'directing', seen: 0, inProgress: 0, total: 5, inCatalog: 5 }],
    });

    expect(summary?.state).toBe('zero');
    expect(summary?.next?.slot).toBe('start');
  });

  describe('when every counted work of the main role is seen', () => {
    const complete: PersonProgress = {
      ...PROGRESS,
      groups: [{ group: 'directing', seen: 5, inProgress: 0, total: 5, inCatalog: 5 }],
      nextToWatch: null,
    };
    const comingDirecting = creditFixture({
      tmdbId: 1,
      title: 'Дюна: Частина третя',
      creditGroups: ['directing', 'writing'],
      releaseDate: '2026-12-18',
      isUpcoming: true,
      media: { ...creditFixture().media!, slug: 'dune-part-three' },
    });

    it('shows the nearest upcoming work of that role instead of «Далі»', () => {
      const actingFirst = creditFixture({
        tmdbId: 2,
        creditGroups: ['acting'],
        media: { ...creditFixture().media!, slug: 'cameo' },
      });

      expect(summarizeProgress(complete, [actingFirst, comingDirecting])).toMatchObject({
        state: 'complete',
        next: { slot: 'coming', title: 'Дюна: Частина третя', slug: 'dune-part-three' },
      });
    });

    it('shows no tile when nothing of that role is coming to Ratingo', () => {
      const notInCatalog = { ...comingDirecting, media: null };

      expect(summarizeProgress(complete, [notInCatalog])?.next).toBeUndefined();
      expect(summarizeProgress(complete)?.next).toBeUndefined();
    });
  });

  it('keeps the progress under the per-user people key', () => {
    expect(personProgressKey(42)).toEqual(['my-people', 'progress', 42]);
  });
});

describe('ratioBucketOf', () => {
  it.each([
    [0, 25, '0'],
    [1, 200, '1-25'],
    [5, 20, '1-25'],
    [6, 20, '26-50'],
    [10, 20, '26-50'],
    [19, 20, '51-99'],
    [20, 20, '100'],
  ] as const)('puts %i of %i in %s', (seen, total, bucket) => {
    expect(ratioBucketOf(seen, total)).toBe(bucket);
  });
});
