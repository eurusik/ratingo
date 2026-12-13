import { toAuthorProgressSnapshot } from './author-progress.mapper';

describe('toAuthorProgressSnapshot', () => {
  it('stores an unknown snapshot when the author does not track the title', () => {
    expect(toAuthorProgressSnapshot(null)).toEqual({
      season: null,
      episode: null,
      finished: false,
    });
  });

  it('keeps the furthest episode of a show', () => {
    expect(
      toAuthorProgressSnapshot({ kind: 'show', season: 2, episode: 8, finished: false }),
    ).toEqual({ season: 2, episode: 8, finished: false });
  });

  it('keeps a finished show as finished', () => {
    expect(
      toAuthorProgressSnapshot({ kind: 'show', season: 4, episode: 10, finished: true }),
    ).toEqual({ season: 4, episode: 10, finished: true });
  });

  it('maps a watched movie to finished and an unwatched one to not finished', () => {
    expect(toAuthorProgressSnapshot({ kind: 'movie', watched: true })).toEqual({
      season: null,
      episode: null,
      finished: true,
    });
    expect(toAuthorProgressSnapshot({ kind: 'movie', watched: false })).toEqual({
      season: null,
      episode: null,
      finished: false,
    });
  });
});
