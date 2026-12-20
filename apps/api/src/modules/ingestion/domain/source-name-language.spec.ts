import fc from 'fast-check';

import { NON_LATIN_SCRIPT_LANGUAGES } from '@/common/constants/latin-script.constants';

import { sourceNameLanguage } from './source-name-language';

const nonLatinLanguage = fc.constantFrom('ja', 'ko', 'zh', 'cn', 'ru', 'uk', 'ar', 'he', 'th');
const latinLanguage = fc.constantFrom('en', 'fr', 'de', 'es', 'nl', 'pt', 'tr', 'pl');
const asciiName = fc.string({ unit: 'binary-ascii', minLength: 1 });
const nonLatinName = fc
  .tuple(fc.string({ unit: 'binary-ascii' }), fc.constantFrom('両', '오', 'Ж', 'ש', 'ก'))
  .map(([prefix, letter]) => `${prefix}${letter}`);

describe('sourceNameLanguage', () => {
  it('labels a Latin name of a non-Latin-script show as English', () => {
    fc.assert(
      fc.property(asciiName, nonLatinLanguage, (name, language) => {
        expect(sourceNameLanguage(name, language)).toBe('en');
      }),
    );
  });

  it('keeps the show language for a name with non-Latin letters', () => {
    fc.assert(
      fc.property(nonLatinName, fc.oneof(nonLatinLanguage, latinLanguage), (name, language) => {
        expect(sourceNameLanguage(name, language)).toBe(language);
      }),
    );
  });

  it('keeps a Latin-script show language whatever the name', () => {
    fc.assert(
      fc.property(fc.oneof(asciiName, nonLatinName), latinLanguage, (name, language) => {
        expect(sourceNameLanguage(name, language)).toBe(language);
      }),
    );
  });

  it('keeps an unknown show language unknown', () => {
    fc.assert(
      fc.property(fc.string(), (name) => {
        expect(sourceNameLanguage(name, null)).toBeNull();
      }),
    );
  });

  it('reads the show language case-insensitively', () => {
    expect(sourceNameLanguage('Squid Game', ' KO ')).toBe('en');
  });

  it('lists no Latin-script language as non-Latin', () => {
    const latin = ['en', 'fr', 'de', 'es', 'it', 'pt', 'nl', 'pl', 'tr'];
    expect(NON_LATIN_SCRIPT_LANGUAGES.filter((code) => latin.includes(code))).toEqual([]);
  });
});
