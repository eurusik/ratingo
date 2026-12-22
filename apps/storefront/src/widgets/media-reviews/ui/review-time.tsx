'use client';

import { useTranslation } from '@/shared/i18n';
import { useClientNow } from '@/shared/lib';
import { formatFullDate, formatRelativeTime } from '../lib/review-time-format';

interface ReviewTimeProps {
  date: string;
  isShort?: boolean;
}

export function ReviewTime({ date, isShort = false }: ReviewTimeProps) {
  const { dict, locale } = useTranslation();
  const now = useClientNow();

  return (
    <time dateTime={date} title={formatFullDate(date, locale)}>
      {formatRelativeTime(date, now, locale, dict.reviews.card.justNow, isShort ? 'short' : 'long')}
    </time>
  );
}
