import type { FixField } from '@/shared/api';

interface FixedEpisode {
  seasonNumber: number;
  episodeNumber: number;
}

export interface FixPlace {
  mediaItemId: string;
  episode?: FixedEpisode;
}

export type TextKind = 'title' | 'overview';

const TEXT_KINDS: Readonly<Record<FixField, TextKind>> = {
  'media.title': 'title',
  'media.originalTitle': 'title',
  'media.englishTitle': 'title',
  'media.overview': 'overview',
  'episode.title': 'title',
  'episode.overview': 'overview',
};

export function isKnownField(field: string): field is FixField {
  return Object.hasOwn(TEXT_KINDS, field);
}

export function textKindOf(field: FixField): TextKind {
  return TEXT_KINDS[field];
}

export function trimmedText(text: string | null | undefined): string | null {
  return text?.trim() || null;
}
