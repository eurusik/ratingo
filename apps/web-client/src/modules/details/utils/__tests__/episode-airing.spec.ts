import { isUpcomingEpisode } from '../episode-airing';

const NOW = Date.parse('2026-12-25T09:35:00Z');
const PLACEHOLDER = '2026-12-25T17:00:00Z';

describe('isUpcomingEpisode', () => {
  it.each([
    ['a day-only episode is open from Kyiv midnight', PLACEHOLDER, '2026-12-24T22:00:00Z', false],
    ['an exact time is still ahead', PLACEHOLDER, PLACEHOLDER, true],
    ['a response without airedFrom falls back to the air date', PLACEHOLDER, undefined, true],
    ['an undated episode is not upcoming', null, null, false],
  ])('%s', (_name, airDate, airedFrom, expected) => {
    expect(isUpcomingEpisode({ airDate, airedFrom }, NOW)).toBe(expected);
  });
});
