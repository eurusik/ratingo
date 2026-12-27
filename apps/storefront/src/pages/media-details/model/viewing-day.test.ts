import fc from 'fast-check';
import { timeOnDay, viewingDay } from './viewing-day';

const NOW = new Date('2026-12-27T18:30:00').getTime();

describe('the time of a viewing on a chosen day', () => {
  it('is now for today', () => {
    expect(timeOnDay('2026-12-27', NOW)).toBe(new Date(NOW).toISOString());
  });

  it('is noon for a past day', () => {
    expect(timeOnDay('2025-02-14', NOW)).toBe(new Date(2025, 1, 14, 12).toISOString());
  });

  it('stays on the chosen day and never goes past now', () => {
    fc.assert(
      fc.property(
        fc.date({ min: new Date(1900, 0, 1), max: new Date(NOW), noInvalidDate: true }),
        (date) => {
          const day = viewingDay(date.toISOString());
          const time = timeOnDay(day, NOW);
          expect(viewingDay(time)).toBe(day);
          expect(Date.parse(time)).toBeLessThanOrEqual(NOW);
        },
      ),
    );
  });
});
