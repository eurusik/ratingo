import { getDictionary } from '@/shared/i18n';
import { dayHeading } from './history-day-heading';

const uk = getDictionary('uk');
const NOW = new Date(2026, 11, 2, 15, 0).getTime();

describe('dayHeading', () => {
  it('names today and yesterday and keeps the short weekday with the date', () => {
    expect(dayHeading('2026-12-02', NOW, 'uk', uk)).toEqual({
      label: 'Сьогодні',
      date: expect.stringMatching(/^ср, 2 груд/),
    });
    expect(dayHeading('2026-12-01', NOW, 'uk', uk).label).toBe('Вчора');
  });

  it('names older days by their weekday', () => {
    expect(dayHeading('2026-11-28', NOW, 'uk', uk)).toEqual({
      label: 'Субота',
      date: expect.stringMatching(/^28 лист/),
    });
  });

  it('adds the year to days from another year', () => {
    expect(dayHeading('2025-11-28', NOW, 'uk', uk).date).toMatch(/2025/);
  });
});
