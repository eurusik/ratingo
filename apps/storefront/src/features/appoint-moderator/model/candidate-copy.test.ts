import type { TeamCandidate } from '@/shared/api';
import { getDictionary } from '@/shared/i18n';
import { candidateDetails, youngAccountAge } from './candidate-copy';

const NOW = new Date(2026, 11, 29, 12).getTime();

const registered = (daysAgo: number) => ({
  registeredAt: new Date(2026, 11, 29 - daysAgo, 9).toISOString(),
});

const candidate: TeamCandidate = {
  id: 'taras',
  username: 'taras_v',
  avatarUrl: null,
  role: null,
  registeredAt: '2026-03-03T10:00:00.000Z',
  reviewsCount: 14,
};

describe('youngAccountAge', () => {
  it.each([
    [0, 'сьогодні'],
    [1, 'учора'],
    [7, '7 днів тому'],
    [8, undefined],
    [300, undefined],
  ])('%i days after signing up reads as %s', (daysAgo, text) => {
    expect(youngAccountAge(registered(daysAgo), NOW, 'uk')).toBe(text);
  });

  it('is unknown before the page knows the time of the reader', () => {
    expect(youngAccountAge(registered(0), Number.POSITIVE_INFINITY, 'uk')).toBeUndefined();
  });

  it('counts an account from the future as new', () => {
    expect(youngAccountAge(registered(-1), NOW, 'uk')).toBe('сьогодні');
  });
});

describe('candidateDetails', () => {
  it.each([
    ['uk', 14, '3 березня 2026 · 14 відгуків'],
    ['uk', 1, '3 березня 2026 · 1 відгук'],
    ['uk', 0, '3 березня 2026 · Відгуків ще немає'],
    ['en', 2, 'March 3, 2026 · 2 reviews'],
  ] as const)('in %s with %i reviews reads as %s', (locale, reviewsCount, text) => {
    expect(candidateDetails({ ...candidate, reviewsCount }, getDictionary(locale), locale)).toBe(
      text,
    );
  });
});
