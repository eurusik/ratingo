import { formatMoment } from './moment';

const NOW = new Date(2026, 11, 28, 15, 0).getTime();
const at = (...parts: [number, number, number, number, number]) => new Date(...parts).toISOString();

describe('formatMoment', () => {
  it.each([
    ['a minute at least', at(2026, 11, 28, 15, 0), '1 хвилину тому'],
    ['minutes within the hour', at(2026, 11, 28, 14, 58), '2 хвилини тому'],
    ['the clock for earlier today', at(2026, 11, 28, 9, 5), 'сьогодні, 09:05'],
    ['the clock for yesterday', at(2026, 11, 27, 23, 40), 'учора, 23:40'],
    ['a date for older days', at(2026, 11, 19, 12, 0), '19 грудня'],
    ['the year when it is another one', at(2025, 11, 19, 12, 0), '19 грудня 2025 р.'],
  ])('shows %s', (_name, date, expected) => {
    expect(formatMoment(date, NOW, 'uk')).toBe(expected);
  });

  it('does not run ahead when the clock of the device is behind', () => {
    expect(formatMoment(at(2026, 11, 28, 15, 5), NOW, 'uk')).toBe('1 хвилину тому');
  });

  it('stays empty until the time is known', () => {
    expect(formatMoment(at(2026, 11, 28, 9, 5), Number.POSITIVE_INFINITY, 'uk')).toBe('');
    expect(formatMoment('not a date', NOW, 'uk')).toBe('');
  });
});
