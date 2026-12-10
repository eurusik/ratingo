import type { PersonProgress } from '@/shared/api';
import { personProgressKey, summarizeProgress } from './use-person-progress';

const PROGRESS: PersonProgress = {
  groups: [
    { group: 'acting', seen: 1, inProgress: 0, total: 4, inCatalog: 4 },
    { group: 'directing', seen: 7, inProgress: 1, total: 25, inCatalog: 20 },
  ],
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
  it('counts the main role and names the next title with its year', () => {
    expect(summarizeProgress(PROGRESS, 'directing')).toEqual({
      group: 'directing',
      seen: 7,
      total: 25,
      next: { title: 'Ворог', year: 2013, type: 'movie', slug: 'enemy' },
    });
  });

  it('falls back to the first role when the main one has no progress', () => {
    expect(summarizeProgress(PROGRESS, 'writing')?.group).toBe('acting');
  });

  it('has nothing to show without credits', () => {
    expect(summarizeProgress({ groups: [], nextToWatch: null }, 'directing')).toBeUndefined();
    expect(
      summarizeProgress(
        {
          groups: [{ group: 'acting', seen: 0, inProgress: 0, total: 0, inCatalog: 0 }],
          nextToWatch: null,
        },
        'acting',
      ),
    ).toBeUndefined();
  });

  it('keeps the progress under the per-user people key', () => {
    expect(personProgressKey(42)).toEqual(['my-people', 'progress', 42]);
  });
});
