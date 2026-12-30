import fc from 'fast-check';
import type { Locale } from '@/shared/i18n';
import {
  originalTitleLang,
  readableScriptsFor,
  isUnreadableTitle,
  needsEnglishFallback,
  secondaryTitle,
  shownOriginalTitle,
} from './original-title';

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

describe('secondaryTitle', () => {
  const anime = {
    originalTitle: '呪術廻戦',
    originalLanguage: 'ja',
    englishTitle: 'JUJUTSU KAISEN',
  };
  const squidGame = {
    originalTitle: '오징어 게임',
    originalLanguage: 'ko',
    englishTitle: 'Squid Game',
  };

  it('shows a readable original in its own language', () => {
    expect(
      secondaryTitle(
        {
          title: 'Амелі',
          originalTitle: 'Le Fabuleux Destin d’Amélie Poulain',
          originalLanguage: 'fr',
          englishTitle: 'Amélie',
        },
        'uk',
      ),
    ).toEqual({ text: 'Le Fabuleux Destin d’Amélie Poulain', lang: 'fr' });
  });

  it('falls back to the English title, marked en, for an unreadable original', () => {
    expect(secondaryTitle({ title: 'Магічна битва', ...anime }, 'uk')).toEqual({
      text: 'JUJUTSU KAISEN',
      lang: 'en',
    });
    expect(secondaryTitle({ title: 'Гра в кальмара', ...squidGame }, 'uk')).toEqual({
      text: 'Squid Game',
      lang: 'en',
    });
  });

  it('shows nothing on an English page that already shows the English title', () => {
    expect(secondaryTitle({ title: 'Squid Game', ...squidGame }, 'en')).toBeUndefined();
    expect(secondaryTitle({ title: 'Jujutsu Kaisen', ...anime }, 'en')).toBeUndefined();
  });

  it('hides the line when the original matches the title, even with an English title', () => {
    expect(
      secondaryTitle(
        { title: 'Зрадники', originalTitle: 'Зрадники', englishTitle: 'The Traitors' },
        'uk',
      ),
    ).toBeUndefined();
  });

  it('hides the line when the English title matches the title or both are missing', () => {
    expect(
      secondaryTitle(
        { title: 'Squid Game', originalTitle: '오징어 게임', englishTitle: 'squid game' },
        'uk',
      ),
    ).toBeUndefined();
    expect(
      secondaryTitle({ title: 'Магічна битва', originalTitle: '呪術廻戦' }, 'uk'),
    ).toBeUndefined();
    expect(secondaryTitle({ title: 'Магічна битва' }, 'uk')).toBeUndefined();
  });

  it('never repeats the title, shows only Latin, and marks English fallbacks en', () => {
    const anyText = fc.option(fc.string({ unit: 'grapheme', maxLength: 30 }), { nil: undefined });
    fc.assert(
      fc.property(
        fc.string({ unit: 'grapheme', maxLength: 30 }),
        anyText,
        anyText,
        fc.constantFrom<Locale>(...LOCALES),
        (title, originalTitle, englishTitle, locale) => {
          const line = secondaryTitle({ title, originalTitle, englishTitle }, locale);
          if (!line) return;
          expect(line.text.toLowerCase()).not.toBe(title.trim().toLowerCase());
          expect(/(?=\p{L})\P{Script=Latin}/u.test(line.text)).toBe(false);
          expect([originalTitle?.trim(), englishTitle?.trim()]).toContain(line.text);
          expect(line.text === originalTitle?.trim() || line.lang === 'en').toBe(true);
        },
      ),
    );
  });
});

describe('secondaryTitle edge cases', () => {
  it('shows English under a Ukrainian title when the original is Cyrillic and differs', () => {
    expect(
      secondaryTitle(
        { title: 'Кухня', originalTitle: 'Кухня. Война за отель', englishTitle: 'The Kitchen' },
        'uk',
      ),
    ).toEqual({ text: 'The Kitchen', lang: 'en' });
  });

  it('shows a different English title on an English page for an unreadable original', () => {
    expect(
      secondaryTitle(
        { title: 'Sorcery Fight', originalTitle: '呪術廻戦', englishTitle: 'Jujutsu Kaisen' },
        'en',
      ),
    ).toEqual({ text: 'Jujutsu Kaisen', lang: 'en' });
  });

  it('hides an English title the reader cannot read either', () => {
    expect(
      secondaryTitle(
        { title: 'Магічна битва', originalTitle: '呪術廻戦', englishTitle: '呪術' },
        'uk',
      ),
    ).toBeUndefined();
  });

  it('maps TMDB language codes on the original line', () => {
    expect(
      secondaryTitle({ title: 'Герой', originalTitle: 'Hero', originalLanguage: 'cn' }, 'uk'),
    ).toEqual({ text: 'Hero', lang: 'en' });
    expect(
      secondaryTitle({ title: 'Невідомо', originalTitle: 'Unknown', originalLanguage: 'xx' }, 'uk'),
    ).toEqual({ text: 'Unknown', lang: 'en' });
    expect(
      secondaryTitle({ title: 'Амелі', originalTitle: 'Amélie', originalLanguage: 'fr' }, 'uk'),
    ).toEqual({ text: 'Amélie', lang: 'fr' });
  });
});

describe('isUnreadableTitle', () => {
  it('is true only for a text with letters outside the reader’s scripts', () => {
    expect(isUnreadableTitle('呪術廻戦', 'uk')).toBe(true);
    expect(isUnreadableTitle('Захар Беркут', 'uk')).toBe(true);
    expect(isUnreadableTitle('Amélie', 'uk')).toBe(false);
  });

  it('is false when there is no title', () => {
    expect(isUnreadableTitle(undefined, 'uk')).toBe(false);
    expect(isUnreadableTitle(null, 'uk')).toBe(false);
    expect(isUnreadableTitle('   ', 'uk')).toBe(false);
  });

  it('asks for the English title only when the original differs from the title', () => {
    const original = { originalTitle: 'Захар Беркут' };
    expect(needsEnglishFallback({ title: 'Захар Беркут', ...original }, 'uk')).toBe(false);
    expect(needsEnglishFallback({ title: 'Беркут', ...original }, 'uk')).toBe(true);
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
