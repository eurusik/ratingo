import { NO_TEXT_LANGUAGE } from '@/entities/fix';
import type { TitleImage } from '@/shared/api';

export type LanguageFilter = string | null;

export interface LanguageOption {
  language: string;
  count: number;
}

export function countInLanguage(images: readonly TitleImage[], language: string): number {
  return images.filter((image) => image.language === language).length;
}

export function languageOptions(
  images: readonly TitleImage[],
  siteLanguage: string,
): LanguageOption[] {
  const languages = new Set([siteLanguage]);
  for (const { language } of images) {
    if (language && language !== NO_TEXT_LANGUAGE) languages.add(language);
  }
  return [...languages].map((language) => ({
    language,
    count: countInLanguage(images, language),
  }));
}

export function imagesInLanguage(
  images: readonly TitleImage[],
  filter: LanguageFilter,
): readonly TitleImage[] {
  return filter === null ? images : images.filter(({ language }) => language === filter);
}
