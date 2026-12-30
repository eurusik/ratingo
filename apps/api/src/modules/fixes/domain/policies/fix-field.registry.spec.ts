import {
  FixField,
  FixWarning,
  type FixWarningType,
  type TextFixField,
} from '../constants/fix.constants';
import { FixValueProblem, InvalidFixValueError } from '../errors/fix.errors';

import {
  acceptFixValue,
  findFixWarnings,
  isNoteworthySourceChange,
  isSameFixValue,
  maxFixLength,
  TEXT_FIELDS,
} from './fix-field.registry';

function problemOf(field: TextFixField, raw: string | null): string {
  try {
    acceptFixValue(field, raw);
  } catch (error) {
    if (error instanceof InvalidFixValueError) return error.problem;
    throw error;
  }
  return 'accepted';
}

describe('acceptFixValue', () => {
  it('keeps a clean value as it is', () => {
    expect(acceptFixValue(FixField.EPISODE_TITLE, 'Виделки')).toBe('Виделки');
  });

  it('turns a multi-line title into one line', () => {
    expect(acceptFixValue(FixField.MEDIA_TITLE, '  Ведмідь\r\n\tі  кухня\u00a0')).toBe(
      'Ведмідь і кухня',
    );
  });

  it('keeps paragraphs of an overview with one blank line at most', () => {
    expect(acceptFixValue(FixField.MEDIA_OVERVIEW, 'Перший. \n\n\n\n  Другий\u2028третій ')).toBe(
      'Перший.\n\nДругий\nтретій',
    );
  });

  it('drops invisible characters and text direction switches', () => {
    expect(acceptFixValue(FixField.EPISODE_TITLE, 'Ви\u200bдел\u202eки\u0007\ufeff')).toBe(
      'Виделки',
    );
  });

  it.each(['👩‍🚀', '👩🏽‍🚀', '👨‍👩‍👧', '❤️‍🔥'])('keeps %s in one piece', (emoji) => {
    expect(acceptFixValue(FixField.EPISODE_TITLE, `Політ ${emoji}`)).toBe(`Політ ${emoji}`);
  });

  it('drops a joiner that joins nothing', () => {
    expect(acceptFixValue(FixField.EPISODE_TITLE, 'Ви\u200dделки 🚀\u200d')).toBe('Виделки 🚀');
  });

  it('joins a letter with its separate accent', () => {
    expect(acceptFixValue(FixField.EPISODE_TITLE, 'І\u0308жа')).toBe('Їжа');
  });

  it.each(Object.keys(TEXT_FIELDS) as TextFixField[])('accepts %s up to its limit', (field) => {
    const { maxLength } = TEXT_FIELDS[field];

    expect(problemOf(field, 'ї'.repeat(maxLength))).toBe('accepted');
    expect(problemOf(field, 'ї'.repeat(maxLength + 1))).toBe(FixValueProblem.TOO_LONG);
  });

  it('lets a longer text of the source be corrected, but not grow', () => {
    const { maxLength } = TEXT_FIELDS[FixField.EPISODE_OVERVIEW];
    const shown = 'ї'.repeat(maxLength + 50);
    const correct = (length: number) => (): string | null =>
      acceptFixValue(FixField.EPISODE_OVERVIEW, 'є'.repeat(length), shown);

    expect(correct(maxLength + 50)()).toHaveLength(maxLength + 50);
    expect(correct(maxLength + 51)).toThrow(
      expect.objectContaining({ problem: FixValueProblem.TOO_LONG }),
    );
    expect(maxFixLength(FixField.EPISODE_OVERVIEW, shown)).toBe(maxLength + 50);
    expect(maxFixLength(FixField.EPISODE_OVERVIEW, null)).toBe(maxLength);
  });

  it('counts an emoji as one character', () => {
    expect(problemOf(FixField.EPISODE_TITLE, '🍴'.repeat(150))).toBe('accepted');
  });

  it.each(['', '   ', '\n', '\u200b', '\u3164', '\u2800 \u115f', '\ufe0f', '\u0301'])(
    'rejects text with nothing to see %j',
    (raw) => {
      expect(problemOf(FixField.EPISODE_OVERVIEW, raw)).toBe(FixValueProblem.EMPTY);
    },
  );

  it('lets every field but the media title go back to the source', () => {
    expect(problemOf(FixField.MEDIA_TITLE, null)).toBe(FixValueProblem.NOT_CLEARABLE);
    expect(acceptFixValue(FixField.MEDIA_OVERVIEW, null)).toBeNull();
    expect(acceptFixValue(FixField.EPISODE_TITLE, null)).toBeNull();
    expect(acceptFixValue(FixField.EPISODE_OVERVIEW, null)).toBeNull();
  });

  it.each([
    'Дивись на https://example.com/film',
    'Дивись на www.example.com',
    'Усі серії на kino-hd.top безкоштовно',
    'Пиши на name@example.org',
    'Дзвони +38 (067) 123-45-67',
    'Дзвони 067 123 45 67',
    'Канал t.me/kino',
    'Канал tg://resolve?domain=kino',
    'Дивись на кіноkino.com',
  ])('rejects contacts in an overview: %s', (raw) => {
    expect(problemOf(FixField.EPISODE_OVERVIEW, raw)).toBe(FixValueProblem.HAS_CONTACTS);
  });

  it.each([
    'Події 1939–1945 років, 24.02.2022 і 12 000 000 людей.',
    'Маркус їде до Копенгагена.Сідні лишається.',
    'Агент 007 отримує 1000000000 доларів.',
    'Він каже: «Привіт»... і зникає.',
    'Людина-павук проти Dr.Strange',
  ])('accepts an ordinary overview: %s', (raw) => {
    expect(problemOf(FixField.EPISODE_OVERVIEW, raw)).toBe('accepted');
  });

  it.each(['?', '…', '1', '🍴', '第七話'])(
    'accepts a title without letters of our alphabet: %s',
    (raw) => {
      expect(problemOf(FixField.EPISODE_TITLE, raw)).toBe('accepted');
    },
  );

  it('accepts a title that looks like an address', () => {
    expect(problemOf(FixField.EPISODE_TITLE, 'eps1.0_hellofriend.mov')).toBe('accepted');
    expect(problemOf(FixField.MEDIA_TITLE, 'Startup.com')).toBe('accepted');
  });
});

describe('findFixWarnings', () => {
  it('warns about letters that exist only in Russian', () => {
    const warningsOf = (value: string | null): FixWarningType[] =>
      findFixWarnings(FixField.EPISODE_TITLE, value);

    expect(warningsOf('Это не то')).toEqual([FixWarning.RUSSIAN_LETTERS]);
    expect(warningsOf('Це не те')).toEqual([]);
    expect(warningsOf(null)).toEqual([]);
  });

  it('accepts them in a title that keeps its own language', () => {
    expect(findFixWarnings(FixField.MEDIA_ORIGINAL_TITLE, 'Съёмки')).toEqual([]);
    expect(findFixWarnings(FixField.MEDIA_TITLE, 'Съёмки')).toEqual([FixWarning.RUSSIAN_LETTERS]);
  });
});

describe('isSameFixValue', () => {
  it('ignores spacing and treats an empty column as no value', () => {
    expect(isSameFixValue(FixField.EPISODE_TITLE, ' Виделки ', 'Виделки')).toBe(true);
    expect(isSameFixValue(FixField.EPISODE_TITLE, '', null)).toBe(true);
    expect(isSameFixValue(FixField.EPISODE_TITLE, 'Виделки', 'Ножі')).toBe(false);
  });
});

describe('isNoteworthySourceChange', () => {
  const ours = 'Виделки';
  const previous = 'Forks';

  it('notices a new Ukrainian text of the source', () => {
    expect(
      isNoteworthySourceChange(FixField.EPISODE_TITLE, { previous, next: 'Вилки', ours }),
    ).toBe(true);
  });

  it.each([
    ['the source has nothing', null],
    ['the text is not Ukrainian', 'The Forks'],
    ['the title is a placeholder', 'Серія 7'],
    ['the source came to our text', ' Виделки'],
  ])('stays quiet when %s', (_, next) => {
    expect(isNoteworthySourceChange(FixField.EPISODE_TITLE, { previous, next, ours })).toBe(false);
  });

  it.each([FixField.MEDIA_ORIGINAL_TITLE, FixField.MEDIA_ENGLISH_TITLE])(
    'stays quiet about a Ukrainian %s',
    (field) => {
      expect(isNoteworthySourceChange(field, { previous, next: 'Вилки', ours })).toBe(false);
    },
  );

  it('stays quiet about another picture of the source', () => {
    const change = { previous: '/a.jpg', next: '/b.jpg', ours: '/ours.jpg' };
    expect(isNoteworthySourceChange(FixField.MEDIA_POSTER, change)).toBe(false);
  });

  it('stays quiet when the source repeats itself', () => {
    expect(
      isNoteworthySourceChange(FixField.EPISODE_TITLE, { previous: 'Вилки', next: 'Вилки', ours }),
    ).toBe(false);
  });
});
