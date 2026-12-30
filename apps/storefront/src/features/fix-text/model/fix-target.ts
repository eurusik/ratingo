import type { FixContext, TextFixField } from '@/shared/api';

interface FixedEpisode {
  seasonNumber: number;
  episodeNumber: number;
}

export interface FixPlace {
  mediaItemId: string;
  episode?: FixedEpisode;
}

export type TextKind = 'title' | 'overview';
export type TextName = TextKind | 'originalTitle' | 'englishTitle';

const TEXT_NAMES: Readonly<Record<TextFixField, TextName>> = {
  'media.title': 'title',
  'media.originalTitle': 'originalTitle',
  'media.englishTitle': 'englishTitle',
  'media.overview': 'overview',
  'episode.title': 'title',
  'episode.overview': 'overview',
};

export function isTextField(field: string): field is TextFixField {
  return Object.hasOwn(TEXT_NAMES, field);
}

export function textNameOf(field: TextFixField): TextName {
  return TEXT_NAMES[field];
}

export function textKindOf(field: TextFixField): TextKind {
  return textNameOf(field) === 'overview' ? 'overview' : 'title';
}

export function siteTextOf(context: FixContext | undefined, field: TextFixField): string | null {
  return context?.texts.find((candidate) => candidate.field === field)?.text ?? null;
}

export function trimmedText(text: string | null | undefined): string | null {
  return text?.trim() || null;
}
