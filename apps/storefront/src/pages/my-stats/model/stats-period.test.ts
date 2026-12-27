import { parseStatsPeriod, periodInMode, periodSteps, statsHref, stepKey } from './stats-period';
import { DECEMBER_27, decemberStats, yearStats } from './watch-stats.fixture';

describe('parseStatsPeriod', () => {
  it.each([
    [null, null, { mode: 'month' }],
    ['month', '2026-12', { mode: 'month', at: '2026-12' }],
    ['year', '2025', { mode: 'year', at: '2025' }],
    ['all', '2025', { mode: 'all' }],
    ['month', '2026-13', { mode: 'month' }],
    ['month', '2025', { mode: 'month' }],
    ['week', '2026-12', { mode: 'month', at: '2026-12' }],
  ])('reads %s %s', (period, at, expected) => {
    expect(parseStatsPeriod(period, at)).toEqual(expected);
  });

  it('reads back what it writes', () => {
    const { searchParams } = new URL(statsHref({ mode: 'year', at: '2025' }), 'https://site.test');

    expect(parseStatsPeriod(searchParams.get('period'), searchParams.get('at'))).toEqual({
      mode: 'year',
      at: '2025',
    });
  });
});

describe('stepKey', () => {
  it.each([
    ['2026-01', -1, '2025-12'],
    ['2025-12', 1, '2026-01'],
    ['2026', -1, '2025'],
  ] as const)('goes from %s by %d to %s', (key, step, expected) => {
    expect(stepKey(key, step)).toBe(expected);
  });
});

describe('periodSteps', () => {
  it('stops at the month that goes on', () => {
    expect(periodSteps({ mode: 'month' }, decemberStats(), DECEMBER_27)).toEqual({
      previous: { mode: 'month', at: '2026-11' },
      next: undefined,
    });
  });

  it('stops at the first month with views', () => {
    const first = decemberStats({ period: { key: '2026-10', hasPrevious: false } });

    expect(periodSteps({ mode: 'month', at: '2026-10' }, first, DECEMBER_27)).toEqual({
      previous: undefined,
      next: { mode: 'month', at: '2026-11' },
    });
  });

  it('lets step on while the asked month still loads', () => {
    expect(periodSteps({ mode: 'month', at: '2026-11' }, decemberStats(), DECEMBER_27)).toEqual({
      previous: { mode: 'month', at: '2026-10' },
      next: { mode: 'month', at: '2026-12' },
    });
  });

  it('has nowhere to step in all time or before the latest period is known', () => {
    expect(periodSteps({ mode: 'all' }, undefined, DECEMBER_27)).toEqual({});
    expect(periodSteps({ mode: 'year' }, decemberStats(), DECEMBER_27)).toEqual({});
  });
});

describe('periodInMode', () => {
  it('goes from a month to its year', () => {
    const november2025 = decemberStats({ period: { key: '2025-11' } });

    expect(periodInMode(november2025, 'year')).toEqual({ mode: 'year', at: '2025' });
  });

  it('goes from a year to its last month with views', () => {
    expect(periodInMode(yearStats(), 'month')).toEqual({ mode: 'month', at: '2026-10' });
  });

  it('opens the latest period when nothing is shown yet', () => {
    expect(periodInMode(undefined, 'month')).toEqual({ mode: 'month' });
    expect(periodInMode(decemberStats(), 'all')).toEqual({ mode: 'all' });
  });
});
