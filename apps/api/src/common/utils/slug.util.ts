import slugify from 'slugify';

/**
 * Slug generation configuration.
 */
const SLUG_CONFIG = {
  LOWER: true,
  STRICT: true,
  LOCALE: 'uk',
} as const;

// Minimum slug length to be considered valid (avoid "2", "a", etc.)
const MIN_SLUG_LENGTH = 3;

// Pattern for slugs that are only digits (high collision risk)
const DIGITS_ONLY_PATTERN = /^\d+$/;

const MAX_TITLE_SLUG_LENGTH = 80;

export function slugifyText(text: string): string {
  return slugify(text.trim(), {
    lower: SLUG_CONFIG.LOWER,
    strict: SLUG_CONFIG.STRICT,
    locale: SLUG_CONFIG.LOCALE,
  });
}

const PERSON_SLUG_FALLBACK = 'person';

export function generatePersonSlug(name: string): string {
  return slugifyText(name) || PERSON_SLUG_FALLBACK;
}

/**
 * Generates a URL-friendly slug from a title.
 * Falls back to tmdb-{id} format if:
 * - Title is empty/null
 * - Resulting slug is empty (e.g., Chinese-only titles)
 * - Resulting slug is too short (< 3 chars)
 * - Resulting slug is digits-only (high collision risk)
 *
 * @param title - Media title
 * @param tmdbId - TMDB ID for fallback
 * @returns URL-friendly slug
 */
export function generateSlug(title: string | null | undefined, tmdbId: number): string {
  const trimmedTitle = title?.trim();

  // No title — use tmdb-{id}
  if (!trimmedTitle) {
    return `tmdb-${tmdbId}`;
  }

  const baseSlug = slugifyText(trimmedTitle);

  const slug = truncateSlug(baseSlug);

  // Empty slug (e.g., Chinese-only title "城市印象：深圳")
  // Too short (e.g., "2", "a")
  // Digits-only (e.g., "2", "1984" — high collision risk)
  if (!slug || slug.length < MIN_SLUG_LENGTH || DIGITS_ONLY_PATTERN.test(slug)) {
    return `tmdb-${tmdbId}`;
  }

  return slug;
}

function truncateSlug(slug: string): string {
  if (slug.length <= MAX_TITLE_SLUG_LENGTH) return slug;
  const cut = slug.slice(0, MAX_TITLE_SLUG_LENGTH + 1);
  const lastBreak = cut.lastIndexOf('-');
  return lastBreak >= MIN_SLUG_LENGTH
    ? cut.slice(0, lastBreak)
    : slug.slice(0, MAX_TITLE_SLUG_LENGTH);
}
