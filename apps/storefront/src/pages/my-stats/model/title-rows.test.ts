import { getDictionary } from '@/shared/i18n';
import { titleRow, titlesOfDay, titlesOfPeriod } from './title-rows';
import { decemberStats, media, yearStats } from './watch-stats.fixture';

const dict = getDictionary('uk');
const identityOf = (overrides: Partial<Parameters<typeof titleRow>[0]>) =>
  titleRow(
    { media: media({}), minutes: 100, count: 1, isRepeat: false, atOnceCount: 0, ...overrides },
    dict,
    'uk',
  ).identity;

describe('titleRow', () => {
  const show = media({ type: 'show' });

  it.each([
    [{}, 'Фільм · 1999'],
    [{ media: media({ releaseDate: null }) }, 'Фільм'],
    [{ count: 2, isRepeat: true }, 'Фільм · 1999 · 2 перегляди · повторно'],
    [{ media: show, count: 3 }, 'Серіал · 3 серії'],
    [{ media: show, count: 12, atOnceCount: 10 }, 'Серіал · 12 серій · 10 позначено за один раз'],
    [{ media: show, count: 10, atOnceCount: 10 }, 'Серіал · 10 серій · усі позначено за один раз'],
  ])('describes %#', (title, expected) => {
    expect(identityOf(title)).toBe(expected);
  });
});

describe('titlesOfPeriod', () => {
  const [show] = decemberStats().titles;
  const titles = [{ ...show, atOnceCount: 1 }];

  it('says what was marked in one go only where days are shown', () => {
    expect(titlesOfPeriod(decemberStats({ titles }))[0].atOnceCount).toBe(1);
    expect(titlesOfPeriod(yearStats({ titles }))[0].atOnceCount).toBe(0);
  });
});

describe('titlesOfDay', () => {
  it('takes the names from the titles of the month', () => {
    expect(titlesOfDay(decemberStats(), '2026-12-05')).toEqual([
      expect.objectContaining({
        count: 3,
        minutes: 95,
        media: expect.objectContaining({ title: 'Ведмідь' }),
      }),
    ]);
  });

  it('leaves out a title that the month does not name', () => {
    expect(titlesOfDay(decemberStats({ titles: [] }), '2026-12-05')).toEqual([]);
  });
});
