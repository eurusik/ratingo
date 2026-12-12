import type { PersonProgress } from '@/shared/api';
import { expectedOtherLines, personProgressKey, summarizeProgress } from './use-person-progress';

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
  it('leads with the main group of the response and names the next title with its year', () => {
    expect(summarizeProgress(PROGRESS)).toEqual({
      main: { group: 'directing', seen: 2, total: 5 },
      others: [
        { group: 'acting', seen: 0, total: 22 },
        { group: 'writing', seen: 1, total: 3 },
      ],
      next: { title: 'Ворог', year: 2013, type: 'movie', slug: 'enemy' },
    });
  });

  it('keeps a group with nothing seen as a quiet line', () => {
    expect(summarizeProgress(PROGRESS)?.others.map((line) => line.group)).toContain('acting');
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

  it('keeps the progress under the per-user people key', () => {
    expect(personProgressKey(42)).toEqual(['my-people', 'progress', 42]);
  });
});

describe('expectedOtherLines', () => {
  it('expects one quiet line per group after the main one', () => {
    expect(expectedOtherLines(0)).toBe(0);
    expect(expectedOtherLines(1)).toBe(0);
    expect(expectedOtherLines(3)).toBe(2);
  });
});
