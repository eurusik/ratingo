import { toUserCardDto } from './user-card.mapper';

describe('toUserCardDto', () => {
  const base = {
    id: 'user-1',
    username: 'marta',
    avatarUrl: null,
    joinedAt: new Date('2026-03-01T00:00:00Z'),
    tracked: { shows: 1, movies: 2 },
  };

  it('flattens a watched movie into the shared progress shape', () => {
    expect(
      toUserCardDto({ ...base, progressHere: { kind: 'movie', watched: true } }).progressHere,
    ).toEqual({ kind: 'movie', season: null, episode: null, finished: true });
  });

  it('keeps show progress as is', () => {
    expect(
      toUserCardDto({
        ...base,
        progressHere: { kind: 'show', season: 1, episode: 4, finished: false },
      }).progressHere,
    ).toEqual({ kind: 'show', season: 1, episode: 4, finished: false });
  });

  it('keeps hidden fields null', () => {
    expect(toUserCardDto({ ...base, tracked: null, progressHere: null })).toMatchObject({
      tracked: null,
      progressHere: null,
    });
  });
});
