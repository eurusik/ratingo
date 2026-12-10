import { generatePersonSlug, generateSlug, slugifyText } from './slug.util';

describe('slug.util', () => {
  describe('generatePersonSlug', () => {
    it('transliterates the name', () => {
      expect(generatePersonSlug('Ірина Білик')).toBe('iryna-bilyk');
      expect(generatePersonSlug('Penélope Cruz')).toBe('penelope-cruz');
    });

    it('falls back to a fixed word when nothing is left of the name', () => {
      expect(generatePersonSlug('渡辺 謙')).toBe('person');
    });
  });

  describe('slugifyText', () => {
    it('should transliterate Cyrillic and strip diacritics', () => {
      expect(slugifyText('Ірина Білик')).toBe('iryna-bilyk');
      expect(slugifyText('Penélope Cruz')).toBe('penelope-cruz');
    });

    it('should return an empty string when no letters survive', () => {
      expect(slugifyText('渡辺 謙')).toBe('');
    });
  });

  describe('generateSlug', () => {
    it('should generate slug from title', () => {
      expect(generateSlug('The Matrix', 603)).toBe('the-matrix');
    });

    it('should fallback to tmdb-{id} when title is null', () => {
      expect(generateSlug(null, 603)).toBe('tmdb-603');
    });

    it('should fallback to tmdb-{id} when title is empty', () => {
      expect(generateSlug('', 603)).toBe('tmdb-603');
    });

    it('should fallback to tmdb-{id} when slug is too short', () => {
      expect(generateSlug('ab', 603)).toBe('tmdb-603');
    });

    it('should fallback to tmdb-{id} when slug is digits-only', () => {
      expect(generateSlug('1984', 603)).toBe('tmdb-603');
    });
  });
});
