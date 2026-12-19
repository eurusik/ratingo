import fc from 'fast-check';
import type { Locale } from '@/shared/i18n';
import { originalTitleLang, readableScriptsFor, shownOriginalTitle } from './original-title';

const LOCALES: Locale[] = ['uk', 'en'];

describe('shownOriginalTitle for a Ukrainian reader', () => {
  it('shows a Latin original that differs from the title', () => {
    expect(shownOriginalTitle('Король Талси', 'Tulsa King', 'uk')).toBe('Tulsa King');
    expect(shownOriginalTitle('Амелі', ' Le Fabuleux Destin d’Amélie Poulain ', 'uk')).toBe(
      'Le Fabuleux Destin d’Amélie Poulain',
    );
    expect(shownOriginalTitle('Мейган 2.0', 'M3GAN 2.0', 'uk')).toBe('M3GAN 2.0');
  });

  it('hides Cyrillic originals, the reader’s own script, for now', () => {
    expect(shownOriginalTitle('Слуга народу', 'Слуга народу 2', 'uk')).toBeUndefined();
    expect(shownOriginalTitle('Кухня', 'Кухня. Война за отель', 'uk')).toBeUndefined();
  });

  it('hides originals in scripts the reader does not read', () => {
    expect(shownOriginalTitle('Магічна битва', '呪術廻戦', 'uk')).toBeUndefined();
    expect(shownOriginalTitle('Гра в кальмара', '오징어 게임', 'uk')).toBeUndefined();
    expect(shownOriginalTitle('Сьоґун', 'Shōgun 将軍', 'uk')).toBeUndefined();
  });
});

describe('shownOriginalTitle for an English reader', () => {
  it('shows nothing for an English title the page already displays', () => {
    expect(shownOriginalTitle('Tulsa King', 'Tulsa King', 'en')).toBeUndefined();
  });

  it('shows a French original under its English title', () => {
    expect(shownOriginalTitle('Amélie', 'Le Fabuleux Destin d’Amélie Poulain', 'en')).toBe(
      'Le Fabuleux Destin d’Amélie Poulain',
    );
  });

  it('hides Cyrillic and Japanese originals', () => {
    expect(shownOriginalTitle('Servant of the People', 'Слуга народу', 'en')).toBeUndefined();
    expect(shownOriginalTitle('Jujutsu Kaisen', '呪術廻戦', 'en')).toBeUndefined();
  });
});

describe.each(LOCALES)('shownOriginalTitle for %s', (locale) => {
  it('hides an original that matches the title, ignoring case and spaces', () => {
    expect(shownOriginalTitle('Dune', 'Dune', locale)).toBeUndefined();
    expect(shownOriginalTitle('FROM', '  From ', locale)).toBeUndefined();
  });

  it('hides an empty original or one with no letters', () => {
    expect(shownOriginalTitle('Кіборги', null, locale)).toBeUndefined();
    expect(shownOriginalTitle('Кіборги', undefined, locale)).toBeUndefined();
    expect(shownOriginalTitle('Кіборги', '   ', locale)).toBeUndefined();
    expect(
      shownOriginalTitle('Тисяча дев’ятсот вісімдесят чотири', '1984', locale),
    ).toBeUndefined();
  });
});

describe('shownOriginalTitle properties', () => {
  const anyTitle = fc.string({ unit: 'grapheme', maxLength: 40 });
  const anyLocale = fc.constantFrom<Locale>(...LOCALES);
  const NON_LATIN_LETTER = /(?=\p{L})\P{Script=Latin}/u;

  it('returns nothing or a trimmed Latin original that never repeats the title', () => {
    fc.assert(
      fc.property(
        anyTitle,
        fc.option(anyTitle, { nil: undefined }),
        anyLocale,
        (title, original, locale) => {
          const shown = shownOriginalTitle(title, original, locale);
          if (shown === undefined) return;
          expect(shown).toBe(original?.trim());
          expect(shown.toLowerCase()).not.toBe(title.trim().toLowerCase());
          expect(NON_LATIN_LETTER.test(shown)).toBe(false);
        },
      ),
    );
  });

  it('never shows an original that only differs from the title by case or spaces', () => {
    fc.assert(
      fc.property(anyTitle, anyLocale, (title, locale) => {
        expect(shownOriginalTitle(title, ` ${title.toLowerCase()} `, locale)).toBeUndefined();
      }),
    );
  });
});

describe('readableScriptsFor', () => {
  it('reads only Latin while reader-script originals are off', () => {
    expect(readableScriptsFor('uk', false)).toEqual(['Latin']);
    expect(readableScriptsFor('en', false)).toEqual(['Latin']);
  });

  it('adds the reader’s own script once it is turned on', () => {
    expect(readableScriptsFor('uk', true)).toEqual(['Latin', 'Cyrillic']);
    expect(readableScriptsFor('en', true)).toEqual(['Latin']);
  });
});

describe('originalTitleLang', () => {
  it('uses a Latin-script original language as is', () => {
    expect(originalTitleLang('fr')).toBe('fr');
    expect(originalTitleLang(' ES ')).toBe('es');
  });

  it('falls back to English when the language is unknown', () => {
    expect(originalTitleLang(null)).toBe('en');
    expect(originalTitleLang(undefined)).toBe('en');
    expect(originalTitleLang(' ')).toBe('en');
    expect(originalTitleLang('xx')).toBe('en');
  });

  it('uses English for languages written in another script, since the line is always Latin', () => {
    expect(originalTitleLang('ja')).toBe('en');
    expect(originalTitleLang('ko')).toBe('en');
    expect(originalTitleLang('uk')).toBe('en');
    expect(originalTitleLang('cn')).toBe('en');
  });
});
