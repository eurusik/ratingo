import {
  isPictureField,
  isTextField,
  isTrailerField,
  pictureKindOf,
  textKindOf,
  textNameOf,
  type TextName,
  type TrailerField,
} from '@/entities/fix';
import type { FixReason, ImageKind, PictureFixField, Revision, TextFixField } from '@/shared/api';
import { interpolate, type Dictionary, type Locale } from '@/shared/i18n';
import { trailerSummary } from './trailer-changes';

type ModerationDictionary = Dictionary['moderation'];
type SiteOrigin = keyof ModerationDictionary['changes']['site'];

type NamedField = TextFixField | PictureFixField;

export type KnownField = NamedField | TrailerField;

export function isKnownField(field: string): field is KnownField {
  return isTextField(field) || isPictureField(field) || isTrailerField(field);
}

export function fieldNameOf(field: NamedField): TextName | ImageKind {
  return isPictureField(field) ? pictureKindOf(field) : textNameOf(field);
}

function siteOriginOf({ origin }: Revision): SiteOrigin | null {
  return origin === 'relocate' || origin === 'detach' || origin === 'reattach' ? origin : null;
}

export function revisionPlace(
  { title, seasonNumber, episodeNumber }: Revision,
  { changes }: ModerationDictionary,
): string {
  if (seasonNumber === null || episodeNumber === null) return title.title;
  return interpolate(changes.episodePlace, {
    title: title.title,
    season: seasonNumber,
    episode: episodeNumber,
  });
}

export function reasonLabel(
  code: FixReason,
  field: string,
  { revert }: ModerationDictionary,
): string {
  const isRussianTrailer = code === 'copied_or_russian' && isTrailerField(field);
  return isRussianTrailer ? revert.trailer.inRussian : revert.reasons[code];
}

export function revisionSummary(revision: Revision, dict: Dictionary, locale: Locale): string {
  const { changes } = dict.moderation;
  const { field, origin, textBefore, textAfter, pictureBefore, pictureAfter, isAfterOurs } =
    revision;
  if (revision.trailer) return trailerSummary(revision.trailer, dict, locale);
  if (!isKnownField(field) || isTrailerField(field)) return changes.unknown;
  const siteOrigin = siteOriginOf(revision);
  if (siteOrigin && isTextField(field)) return changes.site[siteOrigin][textKindOf(field)];
  const name = fieldNameOf(field);
  const before = textBefore ?? '';
  const after = textAfter ?? '';
  if (!after && !pictureAfter) return changes.removed[name];
  if (origin === 'revert') return interpolate(changes.restored[name], { after });
  if (!isAfterOurs) return changes.cleared[name];
  if (!before && !pictureBefore) return interpolate(changes.added[name], { after });
  return interpolate(changes.changed[name], { before, after });
}

export function revisionAuthor(revision: Revision, { changes }: ModerationDictionary): string {
  if (revision.actor) return revision.actor.username;
  return siteOriginOf(revision) ? changes.bySite : changes.unknownAuthor;
}
