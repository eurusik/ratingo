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

    it('should cut a long title at a word boundary so the slug with a tmdb suffix stays a valid route param', () => {
      const slug = generateSlug(
        'Four Identical Men Who Can Only Be Distinguished by Their Shirts Discussing If They Should Killing a Fifth Man',
        1234567,
      );

      expect(slug.length).toBeLessThanOrEqual(80);
      expect(slug).toBe(
        'four-identical-men-who-can-only-be-distinguished-by-their-shirts-discussing-if',
      );
      expect(`${slug}-1234567`.length).toBeLessThanOrEqual(100);
    });

    it('should not cut a long slug down to a short first word', () => {
      const slug = generateSlug(`Ab ${'c'.repeat(100)}`, 7);

      expect(slug).toBe(`ab-${'c'.repeat(77)}`);
    });

    it('should cut a single very long word without leaving it empty', () => {
      expect(generateSlug('a'.repeat(120), 1)).toBe('a'.repeat(80));
    });

    it('should fallback to tmdb-{id} when slug is digits-only', () => {
      expect(generateSlug('1984', 603)).toBe('tmdb-603');
    });
  });
});
