import { pluralize } from '@ratingo/web-core/lib';
import { interpolate, type Dictionary, type Locale } from '@/shared/i18n';
import { formatCompactCount } from '@/shared/lib';

export function ratingCountLabel(dict: Dictionary, locale: Locale, count: number): string {
  return interpolate(pluralize(count, dict.reviews.community.count, locale), {
    count: formatCompactCount(locale, count),
  });
}
