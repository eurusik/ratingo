import { watchedOnDate } from './history-watched-on';

const NOW = Date.parse('2026-12-14T12:00:00Z');

describe('watchedOnDate', () => {
  it('shows the day and month for this year in the service time zone', () => {
    expect(watchedOnDate('2026-03-11T22:30:00Z', 'uk', NOW)).toBe('12 березня');
  });

  it('adds the year for an earlier year', () => {
    expect(watchedOnDate('2024-07-01T10:00:00Z', 'en', NOW)).toBe('July 1, 2024');
  });

  it('shows nothing for a date it cannot read', () => {
    expect(watchedOnDate('not a date', 'uk', NOW)).toBeUndefined();
  });
});
