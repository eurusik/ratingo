import type { FixContext, FixField, ImageKind, PictureFixField, TextFixField } from '@/shared/api';

interface FixedEpisode {
  seasonNumber: number;
  episodeNumber: number;
}

export interface FixPlace {
  mediaItemId: string;
  episode?: FixedEpisode;
}

export interface PublishedFix {
  field: FixField;
  revisionId: string;
  seq: number;
  valueBefore: string | null;
  valueAfter: string | null;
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

const PICTURE_KINDS: Readonly<Record<PictureFixField, ImageKind>> = {
  'media.posterPath': 'poster',
  'media.backdropPath': 'backdrop',
};

export const TRAILER_FIELD = 'media.videos' satisfies FixField;

export type TrailerField = typeof TRAILER_FIELD;

export function isTextField(field: string): field is TextFixField {
  return Object.hasOwn(TEXT_NAMES, field);
}

export function textNameOf(field: TextFixField): TextName {
  return TEXT_NAMES[field];
}

export function textKindOf(field: TextFixField): TextKind {
  return textNameOf(field) === 'overview' ? 'overview' : 'title';
}

export function isPictureField(field: string): field is PictureFixField {
  return Object.hasOwn(PICTURE_KINDS, field);
}

export function pictureKindOf(field: PictureFixField): ImageKind {
  return PICTURE_KINDS[field];
}

export function isTrailerField(field: string): field is TrailerField {
  return field === TRAILER_FIELD;
}

export function siteTextOf(context: FixContext | undefined, field: TextFixField): string | null {
  return context?.texts.find((candidate) => candidate.field === field)?.text ?? null;
}

export function trimmedText(text: string | null | undefined): string | null {
  return text?.trim() || null;
}
