import fc from 'fast-check';
import { shownOriginalTitle } from './original-title';

describe('shownOriginalTitle', () => {
  it('shows a Latin original that differs from the title', () => {
    expect(shownOriginalTitle('Король Талси', 'Tulsa King')).toBe('Tulsa King');
    expect(shownOriginalTitle('Амелі', ' Le Fabuleux Destin d’Amélie Poulain ')).toBe(
      'Le Fabuleux Destin d’Amélie Poulain',
    );
  });

  it('keeps digits and punctuation in a Latin original', () => {
    expect(shownOriginalTitle('Мейган 2.0', 'M3GAN 2.0')).toBe('M3GAN 2.0');
  });

  it('hides the original when it matches the title, ignoring case and spaces', () => {
    expect(shownOriginalTitle('Dune', 'Dune')).toBeUndefined();
    expect(shownOriginalTitle('FROM', '  From ')).toBeUndefined();
  });

  it('hides an empty original', () => {
    expect(shownOriginalTitle('Кіборги', null)).toBeUndefined();
    expect(shownOriginalTitle('Кіборги', undefined)).toBeUndefined();
    expect(shownOriginalTitle('Кіборги', '   ')).toBeUndefined();
  });

  it('hides an original not written in Latin script', () => {
    expect(shownOriginalTitle('Слуга народу', 'Слуга народу 2')).toBeUndefined();
    expect(shownOriginalTitle('Магічна битва', '呪術廻戦')).toBeUndefined();
    expect(shownOriginalTitle('Гра в кальмара', '오징어 게임')).toBeUndefined();
    expect(shownOriginalTitle('Сьоґун', 'Shōgun 将軍')).toBeUndefined();
  });

  it('hides an original with no letters at all', () => {
    expect(shownOriginalTitle('Тисяча дев’ятсот вісімдесят чотири', '1984')).toBeUndefined();
  });
});

describe('shownOriginalTitle properties', () => {
  const anyTitle = fc.string({ unit: 'grapheme', maxLength: 40 });
  const NON_LATIN_LETTER = /(?=\p{L})\P{Script=Latin}/u;

  it('returns nothing or a trimmed original that never repeats the title', () => {
    fc.assert(
      fc.property(anyTitle, fc.option(anyTitle, { nil: undefined }), (title, original) => {
        const shown = shownOriginalTitle(title, original);
        if (shown === undefined) return;
        expect(shown).toBe(original?.trim());
        expect(shown.toLowerCase()).not.toBe(title.trim().toLowerCase());
        expect(NON_LATIN_LETTER.test(shown)).toBe(false);
      }),
    );
  });

  it('never shows an original that only differs from the title by case or spaces', () => {
    fc.assert(
      fc.property(anyTitle, (title) => {
        expect(shownOriginalTitle(title, ` ${title.toLowerCase()} `)).toBeUndefined();
      }),
    );
  });
});
