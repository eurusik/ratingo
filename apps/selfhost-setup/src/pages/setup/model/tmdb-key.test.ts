import { looksLikeAccessToken } from './tmdb-key';

describe('looksLikeAccessToken', () => {
  it.each([
    ['0123456789abcdef0123456789abcdef', false],
    ['  0123456789abcdef0123456789abcdef  ', false],
    ['', false],
    ['eyJhbGciOiJIUzI1NiJ9.payload.signature', true],
    ['x'.repeat(65), true],
  ])('%s -> %s', (value, expected) => {
    expect(looksLikeAccessToken(value)).toBe(expected);
  });
});
