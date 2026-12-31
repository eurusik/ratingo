import { languageName } from './language-name';

describe('languageName', () => {
  it.each([
    ['de', 'uk', 'Німецька'],
    ['uk', 'en', 'Ukrainian'],
    ['cn', 'uk', 'Кантонська'],
    ['not a language', 'uk', 'NOT A LANGUAGE'],
  ] as const)('names %s for a %s reader', (language, locale, name) => {
    expect(languageName(language, locale)).toBe(name);
  });
});
