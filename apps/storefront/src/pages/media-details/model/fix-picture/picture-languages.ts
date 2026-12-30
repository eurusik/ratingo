import { NO_TEXT_LANGUAGE } from '@/entities/fix';
import type { TitleImage } from '@/shared/api';
import { isOwnImagePath } from '@/shared/config';

export const OWN_PICTURES = 'own';

export type LanguageFilter = string | null;

export interface LanguageOption {
  language: string;
  count: number;
}

export function isLanguage(filter: LanguageFilter): filter is string {
  return filter !== null && filter !== NO_TEXT_LANGUAGE && filter !== OWN_PICTURES;
}

export function countInFilter(images: readonly TitleImage[], filter: LanguageFilter): number {
  return imagesInFilter(images, filter).length;
}

export function languageOptions(
  images: readonly TitleImage[],
  siteLanguage: string,
): LanguageOption[] {
  const languages = new Set([siteLanguage]);
  for (const { language } of images) {
    if (language && isLanguage(language)) languages.add(language);
  }
  return [...languages].map((language) => ({ language, count: countInFilter(images, language) }));
}

export function imagesInFilter(
  images: readonly TitleImage[],
  filter: LanguageFilter,
): readonly TitleImage[] {
  if (filter === null) return images;
  if (filter === OWN_PICTURES) return images.filter(({ path }) => isOwnImagePath(path));
  return images.filter(({ language }) => language === filter);
}
