import { siteTextOf } from '@/entities/fix';
import type { FixContext, TextFixField } from '@/shared/api';
import type { Locale } from '@/shared/i18n';
import { isUnreadableTitle, secondaryTitle } from '@/shared/lib';

export type TitleText = Extract<TextFixField, 'media.title' | 'media.overview'>;

export function fieldsEditedWith(
  text: TitleText,
  context: FixContext | undefined,
  locale: Locale,
): TextFixField[] {
  if (text !== 'media.title') return [text];
  const isEnglishShown = isUnreadableTitle(siteTextOf(context, 'media.originalTitle'), locale);
  return [text, isEnglishShown ? 'media.englishTitle' : 'media.originalTitle'];
}

export function titleTextSummary(
  field: TitleText,
  context: FixContext,
  locale: Locale,
): string | null {
  const text = siteTextOf(context, field);
  if (field !== 'media.title' || !text) return text;
  const second = secondaryTitle(
    {
      title: text,
      originalTitle: siteTextOf(context, 'media.originalTitle'),
      englishTitle: siteTextOf(context, 'media.englishTitle'),
    },
    locale,
  );
  return second ? `${text}, ${second.text}` : text;
}
