import * as fc from 'fast-check';

import { createFallbackSlug } from './slug.utils';
import { titleWordsFromSlug, tmdbIdFromFallbackSlug } from './legacy-slug.utils';

const tmdbId = fc.integer({ min: 1, max: 999_999_999 });
const word = fc.stringMatching(/^[a-z0-9]{1,12}$/);

describe('legacy slug utils', () => {
  it('reads back the tmdb id of every fallback slug', () => {
    fc.assert(
      fc.property(tmdbId, (id) => {
        expect(tmdbIdFromFallbackSlug(createFallbackSlug(id))).toBe(id);
        expect(tmdbIdFromFallbackSlug(`show-${id}`)).toBe(id);
      }),
    );
  });

  it('never takes a tmdb id from a title slug that only ends in a number', () => {
    fc.assert(
      fc.property(fc.array(word, { minLength: 1, maxLength: 4 }), tmdbId, (words, id) => {
        fc.pre(!['tmdb', 'show', 'movie'].includes(words[0]) || words.length > 1);
        expect(tmdbIdFromFallbackSlug(`${words.join('-')}-${id}`)).toBeNull();
      }),
    );
  });

  it('turns slug words into the space separated form title_norm produces', () => {
    fc.assert(
      fc.property(fc.array(word, { minLength: 1, maxLength: 6 }), (words) => {
        expect(titleWordsFromSlug(words.join('-'))).toBe(words.join(' '));
      }),
    );
  });

  it('matches the legacy English slugs seen in production', () => {
    expect(titleWordsFromSlug('the-amazing-digital-circus-sideshows')).toBe(
      'the amazing digital circus sideshows',
    );
    expect(tmdbIdFromFallbackSlug('tmdb-306121')).toBe(306121);
    expect(tmdbIdFromFallbackSlug('apollo-13')).toBeNull();
    expect(titleWordsFromSlug('---')).toBeNull();
  });
});
