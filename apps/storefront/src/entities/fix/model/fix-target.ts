import type {
  DetailFixField,
  FixContext,
  FixField,
  ImageKind,
  PictureFixField,
  TextFixField,
} from '@/shared/api';

interface FixedEpisode {
  seasonNumber: number;
  episodeNumber: number;
}

export interface FixPlace {
  mediaItemId: string;
  episode?: FixedEpisode;
  stillPath?: string;
}

export interface PublishedFix {
  field: FixField;
  stillPath?: string;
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

export type DetailName =
  | 'releaseDate'
  | 'theatricalReleaseDate'
  | 'digitalReleaseDate'
  | 'runtime'
  | 'ageRating'
  | 'tagline';

const DETAIL_NAMES: Readonly<Record<DetailFixField, DetailName>> = {
  'media.releaseDate': 'releaseDate',
  'media.theatricalReleaseDate': 'theatricalReleaseDate',
  'media.digitalReleaseDate': 'digitalReleaseDate',
  'media.runtime': 'runtime',
  'media.ageRating': 'ageRating',
  'media.tagline': 'tagline',
};

export type PictureName = ImageKind | 'mobileBackdrop';

const PICTURES: Readonly<Record<PictureFixField, { kind: ImageKind; name: PictureName }>> = {
  'media.posterPath': { kind: 'poster', name: 'poster' },
  'media.backdropPath': { kind: 'backdrop', name: 'backdrop' },
  'media.mobileBackdropPath': { kind: 'backdrop', name: 'mobileBackdrop' },
};

export const TRAILER_FIELD = 'media.videos' satisfies FixField;

export type TrailerField = typeof TRAILER_FIELD;

export const STILL_FIELD = 'media.stills' satisfies FixField;

export type StillField = typeof STILL_FIELD;

export const HIDDEN_STILL = 'hidden';

export function isTextField(field: string): field is TextFixField {
  return Object.hasOwn(TEXT_NAMES, field);
}

export function textNameOf(field: TextFixField): TextName {
  return TEXT_NAMES[field];
}

export function textKindOf(field: TextFixField): TextKind {
  return textNameOf(field) === 'overview' ? 'overview' : 'title';
}

export function isDetailField(field: string): field is DetailFixField {
  return Object.hasOwn(DETAIL_NAMES, field);
}

export function detailNameOf(field: DetailFixField): DetailName {
  return DETAIL_NAMES[field];
}

export function isPictureField(field: string): field is PictureFixField {
  return Object.hasOwn(PICTURES, field);
}

export function pictureKindOf(field: PictureFixField): ImageKind {
  return PICTURES[field].kind;
}

export function pictureNameOf(field: PictureFixField): PictureName {
  return PICTURES[field].name;
}

export function isTrailerField(field: string): field is TrailerField {
  return field === TRAILER_FIELD;
}

export function isStillField(field: string): field is StillField {
  return field === STILL_FIELD;
}

export function siteTextOf(context: FixContext | undefined, field: TextFixField): string | null {
  return context?.texts.find((candidate) => candidate.field === field)?.text ?? null;
}

export function trimmedText(text: string | null | undefined): string | null {
  return text?.trim() || null;
}
