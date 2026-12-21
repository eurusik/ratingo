import fc from 'fast-check';

import {
  pickSourceEpisodeTitle,
  pickUkrainianEpisodeTitle,
  pickUkrainianText,
} from './episode-text';

describe('pickUkrainianEpisodeTitle', () => {
  it.each([
    ['Зима близько', 'Зима близько'],
    ['  Рейніра Жорстока ', 'Рейніра Жорстока'],
    ['Серце УЧЗ', 'Серце УЧЗ'],
    ['Їжак у тумані', 'Їжак у тумані'],
    ['Ґудзик', 'Ґудзик'],
    ['Подвір’я', 'Подвір’я'],
    ['Серія з сюрпризом', 'Серія з сюрпризом'],
    ['Emperor і Hanged Man (частина 1)', 'Emperor і Hanged Man (частина 1)'],
    ['«Aerosmith» Наранчі', '«Aerosmith» Наранчі'],
    ['Таємниця King Crimson', 'Таємниця King Crimson'],
    ['The Grateful Dead. Частина 1', 'The Grateful Dead. Частина 1'],
  ])('keeps a real translation %p', (title, expected) => {
    expect(pickUkrainianEpisodeTitle(title)).toBe(expected);
  });

  it.each([
    ['Серія 1'],
    ['серія 12'],
    ['Епізод 3'],
    ['Серия 25'],
    ['Episode 1'],
    ['The Emperor and the Hanged Man, Part 1'],
    ['1893'],
    [''],
    [null],
    [undefined],
  ])('rejects a placeholder or untranslated title %p', (title) => {
    expect(pickUkrainianEpisodeTitle(title)).toBeNull();
  });
});

describe('pickUkrainianText', () => {
  it('keeps Ukrainian text, trimmed', () => {
    expect(pickUkrainianText(' Джон Сноу вирушає на Стіну. ')).toBe('Джон Сноу вирушає на Стіну.');
  });

  it('keeps Ukrainian text that quotes a Latin name', () => {
    expect(pickUkrainianText('Агент Купер приїжджає до Twin Peaks.')).toBe(
      'Агент Купер приїжджає до Twin Peaks.',
    );
  });

  it.each([
    [''],
    ['   '],
    ['Jon Snow heads to the Wall.'],
    ['The crew meets Ведмідь, a Ukrainian pilot, on the night flight.'],
    [null],
    [undefined],
  ])('rejects empty or English text %p', (text) => {
    expect(pickUkrainianText(text)).toBeNull();
  });

  it.each([
    ['Закрытая школа'],
    ['Как уходили кумиры'],
    ['Её выбор'],
    ['Подъезд'],
    ['Привіт, ёжику'],
    ['Мама мила раму, а Эля читала'],
  ])('rejects Russian text, even with mostly shared letters %p', (text) => {
    expect(pickUkrainianText(text)).toBeNull();
    expect(pickUkrainianEpisodeTitle(text)).toBeNull();
  });

  it('keeps the Ukrainian majority rule for overviews', () => {
    expect(pickUkrainianText('Emperor і Hanged Man (частина 1)')).toBeNull();
  });
});

describe('pickSourceEpisodeTitle', () => {
  it.each([
    ['The Adhesive Duck Deficiency', 'The Adhesive Duck Deficiency'],
    ['  Pilot ', 'Pilot'],
    ['1984', '1984'],
    ['Episodes', 'Episodes'],
    ['Tbilisi', 'Tbilisi'],
  ])('keeps a real name %p', (title, expected) => {
    expect(pickSourceEpisodeTitle(title)).toBe(expected);
  });

  it.each([
    ['Episode'],
    ['Episode 5'],
    ['episode5'],
    ['Episode 1.5'],
    ['Episode #1.5'],
    ['Ep. 3'],
    ['TBA'],
    ['tbd'],
    ['To Be Announced'],
    ['Серія 4'],
    ['Епізод 12'],
    [''],
    ['  '],
    [null],
    [undefined],
  ])('rejects a placeholder %p', (title) => {
    expect(pickSourceEpisodeTitle(title)).toBeNull();
  });
});

describe('pickSourceEpisodeTitle properties', () => {
  it('returns nothing or the trimmed input, never a placeholder', () => {
    fc.assert(
      fc.property(fc.option(fc.string({ maxLength: 30 }), { nil: null }), (title) => {
        const picked = pickSourceEpisodeTitle(title);
        expect(picked === null || picked === title?.trim()).toBe(true);
        expect(picked === '' || picked === 'TBA').toBe(false);
      }),
    );
  });

  it('rejects every numbered English placeholder', () => {
    fc.assert(
      fc.property(
        fc.nat({ max: 999 }),
        fc.constantFrom('Episode ', 'episode', 'Ep. ', 'Episode #'),
        (number, prefix) => {
          expect(pickSourceEpisodeTitle(`${prefix}${number}`)).toBeNull();
        },
      ),
    );
  });
});
