import { isWatchedMovie } from './watched-movie.policy';

describe('isWatchedMovie', () => {
  it.each([
    ['completed', null, true],
    ['completed', 80, true],
    ['planned', 0, true],
    ['planned', null, false],
    ['watching', null, false],
    ['dropped', null, false],
  ] as const)('says that a %s movie with rating %p is watched: %p', (state, rating, expected) => {
    expect(isWatchedMovie({ state, rating })).toBe(expected);
  });
});
