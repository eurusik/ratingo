import { MAX_IMAGES, MAX_IMAGES_PER_LANGUAGE } from '../constants/image.constants';
import { NO_LANGUAGE, SITE_LANGUAGE } from '../constants/language.constants';
import type { RatedImage } from '../entities/title-image.entity';

export function arrangeImages(
  images: readonly RatedImage[],
  {
    originalLanguage,
    blockedLanguages,
  }: { originalLanguage: string | null; blockedLanguages: readonly string[] },
): RatedImage[] {
  const languagesFirst = [SITE_LANGUAGE, originalLanguage, NO_LANGUAGE];
  const rankOf = ({ language }: RatedImage): number => {
    const rank = languagesFirst.indexOf(language);
    return rank === -1 ? languagesFirst.length : rank;
  };
  const allowed = images
    .filter(({ language }) => !isBlockedLanguage(language, blockedLanguages))
    .sort((a, b) => rankOf(a) - rankOf(b) || b.rating - a.rating || comparePaths(a, b));
  return keepSomeOfEachLanguage(allowed).slice(0, MAX_IMAGES);
}

export function isBlockedLanguage(
  language: string | null,
  blockedLanguages: readonly string[],
): boolean {
  return language !== null && blockedLanguages.includes(language);
}

function keepSomeOfEachLanguage(images: readonly RatedImage[]): RatedImage[] {
  const counts = new Map<string | null, number>();
  return images.filter(({ language }) => {
    const count = (counts.get(language) ?? 0) + 1;
    counts.set(language, count);
    return count <= MAX_IMAGES_PER_LANGUAGE;
  });
}

function comparePaths(a: RatedImage, b: RatedImage): number {
  if (a.path === b.path) return 0;
  return a.path < b.path ? -1 : 1;
}
