import type { Metadata } from 'next';
import { getDictionary, type Locale } from '@/shared/i18n';

export function changesMetadata(locale: Locale): Metadata {
  return { title: getDictionary(locale).moderation.changes.title, robots: { index: false } };
}

export function changeMetadata(locale: Locale): Metadata {
  return { title: getDictionary(locale).moderation.change.title, robots: { index: false } };
}

export function teamMetadata(locale: Locale): Metadata {
  return { title: getDictionary(locale).moderation.team.title, robots: { index: false } };
}

export function titleChangesMetadata(locale: Locale): Metadata {
  return { title: getDictionary(locale).moderation.titleChanges.title, robots: { index: false } };
}
