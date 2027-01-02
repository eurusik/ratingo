import {
  detailLabel,
  detailNameOf,
  detailText,
  isDetailField,
  isPictureField,
  isStillField,
  isTextField,
  isTrailerField,
  pictureNameOf,
  textKindOf,
  textNameOf,
  type PictureName,
  type StillField,
  type TextName,
  type TrailerField,
  type WrittenField,
} from '@/entities/fix';
import type {
  DetailFixField,
  FixReason,
  MediaType,
  PictureFixField,
  Revision,
  TextFixField,
} from '@/shared/api';
import { interpolate, type Dictionary, type Locale } from '@/shared/i18n';
import { trailerSummary } from './trailer-changes';

type ModerationDictionary = Dictionary['moderation'];
type SiteOrigin = keyof ModerationDictionary['changes']['site'];

type NamedField = TextFixField | PictureFixField;

export type KnownField = NamedField | DetailFixField | TrailerField | StillField;

function isNamedField(field: string): field is NamedField {
  return isTextField(field) || isPictureField(field);
}

export function isKnownField(field: string): field is KnownField {
  return (
    isNamedField(field) || isDetailField(field) || isTrailerField(field) || isStillField(field)
  );
}

export function fieldNameOf(field: NamedField): TextName | PictureName {
  return isPictureField(field) ? pictureNameOf(field) : textNameOf(field);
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
  if (code === 'copied_or_russian' && isTrailerField(field)) return revert.trailer.inRussian;
  if (code === 'inaccurate' && isDetailField(field) && detailNameOf(field) !== 'tagline') {
    return revert.detail.inaccurate;
  }
  return revert.reasons[code];
}

export function isWrittenField(field: string): field is WrittenField {
  return isTextField(field) || isDetailField(field);
}

export function writtenFieldTitle(field: WrittenField, type: MediaType, dict: Dictionary): string {
  return isDetailField(field)
    ? detailLabel(field, type, dict.fixFacts)
    : dict.moderation.change.field[textNameOf(field)];
}

export function shownText(
  field: WrittenField,
  text: string | null,
  { fixFacts }: Dictionary,
  locale: Locale,
): string | null {
  return text && isDetailField(field) ? detailText(field, text, fixFacts, locale) : text;
}

export function emptyTextOf(field: WrittenField, { fixFacts, moderation }: Dictionary): string {
  return isDetailField(field) ? fixFacts.none : moderation.change.noText;
}

function detailSummary(
  { title, textBefore, textAfter }: Revision,
  field: DetailFixField,
  dict: Dictionary,
  locale: Locale,
): string {
  const { detail } = dict.moderation.changes;
  return interpolate(detail.changed, {
    name: writtenFieldTitle(field, title.type, dict),
    before: shownText(field, textBefore, dict, locale) ?? detail.none,
    after: shownText(field, textAfter, dict, locale) ?? detail.none,
  });
}

export function revisionSummary(revision: Revision, dict: Dictionary, locale: Locale): string {
  const { changes } = dict.moderation;
  const { field, origin, textBefore, textAfter, pictureBefore, pictureAfter, isAfterOurs } =
    revision;
  if (revision.trailer) return trailerSummary(revision.trailer, dict, locale);
  if (revision.still) return changes.still[revision.still.kind];
  if (isDetailField(field)) return detailSummary(revision, field, dict, locale);
  if (!isNamedField(field)) return changes.unknown;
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
