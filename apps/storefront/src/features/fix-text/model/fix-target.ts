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

export function textKindOf(field: FixField): TextKind {
  return field === 'media.title' || field === 'episode.title' ? 'title' : 'overview';
}

export function trimmedText(text: string | null | undefined): string | null {
  return text?.trim() || null;
}
