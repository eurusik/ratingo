const FALLBACK_SLUG_PREFIXES = ['tmdb', 'show', 'movie'] as const;
const FALLBACK_SLUG_PATTERN = new RegExp(`^(?:${FALLBACK_SLUG_PREFIXES.join('|')})-(\\d{1,9})$`);

export function fallbackSlugsOf(tmdbId: number): string[] {
  return FALLBACK_SLUG_PREFIXES.map((prefix) => `${prefix}-${tmdbId}`);
}

export function tmdbIdFromFallbackSlug(slug: string): number | null {
  const match = FALLBACK_SLUG_PATTERN.exec(slug);
  if (!match) return null;
  const tmdbId = Number(match[1]);
  return tmdbId > 0 ? tmdbId : null;
}

export function titleWordsFromSlug(slug: string): string | null {
  const words = slug.split('-').filter(Boolean);
  return words.length > 0 ? words.join(' ') : null;
}
