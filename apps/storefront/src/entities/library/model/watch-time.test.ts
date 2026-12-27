import { getDictionary } from '@/shared/i18n';
import { inWatchPeriod } from './watch-period-name';
import { formatWatchTime } from './watch-time';

const texts = getDictionary('uk').stats;
const plain = (text: string) => text.replace(/\s/g, ' ');

describe('formatWatchTime', () => {
  it.each([
    [0, '0 год'],
    [20, '20 хв'],
    [60, '1 год'],
    [80, '1 год 20 хв'],
    [599, '9 год 59 хв'],
    [629, '10 год'],
    [630, '11 год'],
    [90_000, '1 500 год'],
  ])('writes %d minutes as «%s»', (minutes, expected) => {
    expect(plain(formatWatchTime(minutes, texts.time, 'uk'))).toBe(expected);
  });
});

describe('inWatchPeriod', () => {
  const now = new Date(2026, 11, 27).getTime();

  it.each([
    ['2026-12', 'у грудні'],
    ['2026-01', 'у січні'],
    ['2025-11', 'у листопаді 2025 року'],
    ['2025', 'у 2025 році'],
  ])('names %s as «%s»', (key, expected) => {
    expect(inWatchPeriod(key, now, texts)).toBe(expected);
  });
});
