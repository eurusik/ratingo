import { getDictionary } from '@/shared/i18n';
import { shownEpisodeMinutes, summaryNote } from './summary-texts';
import { decemberStats } from './watch-stats.fixture';

const texts = getDictionary('uk').stats;
const noteOf = (...stats: Parameters<typeof decemberStats>) =>
  summaryNote(decemberStats(...stats), texts, 'uk')?.replace(/\s/g, ' ');

const compared = (key: string, basis: 'whole' | 'same_days', minutes: number) => ({
  comparison: { key, basis, minutes },
});

describe('summaryNote', () => {
  it.each([
    [compared('2026-11', 'same_days', 111), 'На 2 год більше, ніж за ті самі дні листопада'],
    [compared('2026-11', 'whole', 311), 'На 1 год 20 хв менше, ніж у листопаді'],
    [compared('2025-12', 'whole', 111), 'На 2 год більше, ніж у грудні'],
    [compared('2025', 'same_days', 111), 'На 2 год більше, ніж за ті самі дні 2025 року'],
    [compared('2025', 'whole', 231), 'Майже стільки ж, як у 2025 році'],
    [{ comparison: null }, undefined],
  ])('says %#', (stats, expected) => {
    expect(noteOf(stats)).toBe(expected);
  });

  it.each([
    [700, undefined],
    [1440, 'Це 1 доба'],
    [1440 * 12, 'Це 12 діб'],
  ])('turns %d minutes of all time into days', (minutes, expected) => {
    expect(
      noteOf({ comparison: null, period: { mode: 'all', key: null }, totals: { minutes } }),
    ).toBe(expected);
  });
});

describe('shownEpisodeMinutes', () => {
  const totals = (movies: number, episodes: number) => ({
    ...decemberStats().totals,
    minutes: movies + episodes,
    movies: { count: 1, minutes: movies, repeats: 0 },
    episodes: { count: 1, minutes: episodes, repeats: 0 },
  });

  it('adds up with the movies to the rounded total', () => {
    expect(shownEpisodeMinutes(totals(630, 630))).toBe(600);
  });

  it('stays exact when one of the numbers is not rounded', () => {
    expect(shownEpisodeMinutes(totals(720, 20))).toBe(20);
  });
});
