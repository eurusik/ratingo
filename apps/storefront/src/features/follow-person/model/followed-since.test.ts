import { formatFollowedSince } from './followed-since';

const NOW = new Date(2026, 11, 10, 12);

describe('formatFollowedSince', () => {
  it('names the day and month of a follow from this year', () => {
    expect(formatFollowedSince(new Date(2026, 11, 10, 9).toISOString(), 'uk', NOW)).toBe(
      '10 грудня',
    );
  });

  it('adds the year to an older follow', () => {
    expect(formatFollowedSince(new Date(2025, 2, 3, 9).toISOString(), 'uk', NOW)).toBe(
      '3 березня 2025 р.',
    );
  });

  it('gives nothing for a date it cannot read', () => {
    expect(formatFollowedSince('not-a-date', 'uk', NOW)).toBeUndefined();
  });
});
