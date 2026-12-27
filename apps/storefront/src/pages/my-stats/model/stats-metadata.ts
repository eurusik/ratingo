import type { Metadata } from 'next';
import { getDictionary, type Locale } from '@/shared/i18n';

export function statsMetadata(locale: Locale): Metadata {
  return { title: getDictionary(locale).my.statsTitle, robots: { index: false } };
}
