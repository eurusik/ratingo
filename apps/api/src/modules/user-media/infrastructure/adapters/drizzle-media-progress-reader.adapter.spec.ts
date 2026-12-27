import { DrizzleMediaProgressReaderAdapter } from './drizzle-media-progress-reader.adapter';

function fakeDb(results: unknown[][]) {
  const queue = [...results];
  const chain: Record<string, unknown> = {};
  for (const method of ['from', 'leftJoin', 'innerJoin', 'where', 'orderBy', 'limit', 'groupBy']) {
    chain[method] = jest.fn(() => chain);
  }
  chain.then = (resolve: (rows: unknown[]) => void) => resolve(queue.shift() ?? []);
  return { select: jest.fn(() => chain) };
}

const USER = 'user-1';
const MEDIA = 'media-1';

describe('DrizzleMediaProgressReaderAdapter', () => {
  describe('getProgress', () => {
    it('returns null for an unknown title', async () => {
      const reader = new DrizzleMediaProgressReaderAdapter(fakeDb([[]]) as never);
      await expect(reader.getProgress(USER, MEDIA)).resolves.toBeNull();
    });

    it('returns null for a movie the user does not track', async () => {
      const db = fakeDb([[{ type: 'movie', state: null }]]);
      await expect(
        new DrizzleMediaProgressReaderAdapter(db as never).getProgress(USER, MEDIA),
      ).resolves.toBeNull();
    });

    it('marks a completed movie as watched and a planned one as not watched', async () => {
      const done = fakeDb([[{ type: 'movie', state: 'completed' }]]);
      await expect(
        new DrizzleMediaProgressReaderAdapter(done as never).getProgress(USER, MEDIA),
      ).resolves.toEqual({ kind: 'movie', watched: true });

      const planned = fakeDb([[{ type: 'movie', state: 'planned' }]]);
      await expect(
        new DrizzleMediaProgressReaderAdapter(planned as never).getProgress(USER, MEDIA),
      ).resolves.toEqual({ kind: 'movie', watched: false });
    });

    it('returns the furthest watched episode of a show being watched', async () => {
      const db = fakeDb([
        [{ type: 'show', state: 'watching', isRewatching: false }],
        [{ season: 2, episode: 8 }],
      ]);
      await expect(
        new DrizzleMediaProgressReaderAdapter(db as never).getProgress(USER, MEDIA),
      ).resolves.toEqual({ kind: 'show', season: 2, episode: 8, finished: false });
    });

    it('counts only a completed show as finished', async () => {
      const db = fakeDb([[{ type: 'show', state: 'completed' }], []]);
      await expect(
        new DrizzleMediaProgressReaderAdapter(db as never).getProgress(USER, MEDIA),
      ).resolves.toEqual({ kind: 'show', season: null, episode: null, finished: true });
    });

    it('keeps the episode of a caught up airing show and does not call it finished', async () => {
      const db = fakeDb([
        [{ type: 'show', state: 'caught_up', isRewatching: false }],
        [{ season: 3, episode: 6 }],
      ]);
      await expect(
        new DrizzleMediaProgressReaderAdapter(db as never).getProgress(USER, MEDIA),
      ).resolves.toEqual({ kind: 'show', season: 3, episode: 6, finished: false });
    });

    it('returns null for a show with neither a state nor watched episodes', async () => {
      const db = fakeDb([[{ type: 'show', state: null }], []]);
      await expect(
        new DrizzleMediaProgressReaderAdapter(db as never).getProgress(USER, MEDIA),
      ).resolves.toBeNull();
    });
  });

  describe('countTracked', () => {
    it('splits tracked titles by type', async () => {
      const db = fakeDb([
        [
          { type: 'show', count: 4 },
          { type: 'movie', count: 7 },
        ],
      ]);
      await expect(
        new DrizzleMediaProgressReaderAdapter(db as never).countTracked(USER),
      ).resolves.toEqual({ shows: 4, movies: 7 });
    });

    it('returns zeros when nothing is tracked', async () => {
      await expect(
        new DrizzleMediaProgressReaderAdapter(fakeDb([[]]) as never).countTracked(USER),
      ).resolves.toEqual({ shows: 0, movies: 0 });
    });
  });
});
