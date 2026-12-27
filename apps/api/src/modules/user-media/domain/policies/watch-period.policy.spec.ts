import { comparisonWindow, isPeriodKey } from './watch-period.policy';

describe('watch period', () => {
  it.each([
    ['month', '2026-12', true],
    ['month', '2026-13', false],
    ['month', '2026', false],
    ['year', '2026', true],
    ['year', '2026-12', false],
    ['all', '2026', false],
  ] as const)('checks the key of a %s: %s', (mode, key, isValid) => {
    expect(isPeriodKey(mode, key)).toBe(isValid);
  });

  describe('comparing with the period before', () => {
    it('takes the whole month once the month is over', () => {
      expect(comparisonWindow('2026-11', '2026-12-12')).toEqual({
        key: '2026-10',
        basis: 'whole',
        firstDay: '2026-10-01',
        lastDay: '2026-10-31',
      });
    });

    it('takes the same days while the month goes on', () => {
      expect(comparisonWindow('2027-01', '2027-01-12')).toEqual({
        key: '2026-12',
        basis: 'same_days',
        firstDay: '2026-12-01',
        lastDay: '2026-12-12',
      });
    });

    it('takes the whole month when it is shorter than the days gone by', () => {
      expect(comparisonWindow('2026-03', '2026-03-30')).toMatchObject({
        basis: 'whole',
        lastDay: '2026-02-28',
      });
    });

    it('takes the year up to the same date', () => {
      expect(comparisonWindow('2026', '2026-06-15')).toEqual({
        key: '2025',
        basis: 'same_days',
        firstDay: '2025-01-01',
        lastDay: '2025-06-15',
      });
    });

    it('ends on 28 February when today is a leap day', () => {
      expect(comparisonWindow('2024', '2024-02-29').lastDay).toBe('2023-02-28');
    });

    it('takes the whole year on its last day', () => {
      expect(comparisonWindow('2026', '2026-12-31').basis).toBe('whole');
    });
  });
});
