import fc from 'fast-check';

import { originalTitleLanguageOf } from './episode-original-title.utils';

const language = fc.option(fc.constantFrom('en', 'ja', 'fr', 'ru', 'uk'));

describe('originalTitleLanguageOf', () => {
  it('has no language without an original title', () => {
    fc.assert(
      fc.property(language, language, (stored, show) => {
        expect(originalTitleLanguageOf(null, stored, show)).toBeNull();
      }),
    );
  });

  it('keeps the language stored with the title', () => {
    fc.assert(
      fc.property(
        fc.string(),
        fc.constantFrom('en', 'ja', 'fr'),
        language,
        (title, stored, show) => {
          expect(originalTitleLanguageOf(title, stored, show)).toBe(stored);
        },
      ),
    );
  });

  it('falls back to the show language when none was stored', () => {
    expect(originalTitleLanguageOf('Безупречная', null, 'ru')).toBe('ru');
    expect(originalTitleLanguageOf('Pilot', null, null)).toBeNull();
  });

  it('labels a TVMaze name in Russian as Russian even when the episode has a TMDB id', () => {
    expect(originalTitleLanguageOf('Безупречная', 'ru', 'ru')).toBe('ru');
  });
});
