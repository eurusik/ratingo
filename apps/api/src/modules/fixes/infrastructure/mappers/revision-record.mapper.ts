import type * as schema from '@/database/schema';
import type { FixFieldType, FixReasonType } from '@/modules/fixes/domain/constants/fix.constants';
import {
  ValueOrigin,
  type RevisionOriginType,
} from '@/modules/fixes/domain/constants/override.constants';
import type {
  RevisionActor,
  RevisionPicture,
  RevisionRecord,
  RevisionTitle,
} from '@/modules/fixes/domain/entities/revision-record.entity';
import {
  isFactField,
  isPictureField,
  isStillField,
  isTextField,
  isTrailerField,
} from '@/modules/fixes/domain/policies/fix-field.registry';
import { describeTrailerRevision } from '@/modules/fixes/domain/policies/revision-trailer.policy';
import { describeStillRevision } from '@/modules/fixes/domain/policies/still-list.policy';

import { toPictureKey, type PictureLanguages, type PictureReference } from '../stores/images.store';

export interface RevisionRow {
  revision: typeof schema.catalogRevisions.$inferSelect;
  title: RevisionTitle;
  actor: (Omit<RevisionActor, 'isProfilePublic'> & { isProfilePublic: boolean | null }) | null;
}

export function listPicturesOf({ revision, title }: RevisionRow): PictureReference[] {
  if (!isPictureField(revision.field as FixFieldType)) return [];
  const { valueBefore, valueAfter, sourceValue } = revision;
  return [valueBefore, valueAfter, sourceValue].flatMap((path) =>
    path ? { mediaItemId: title.id, path } : [],
  );
}

export function toRevisionPicture(
  path: string | null,
  { mediaItemId, languages }: { mediaItemId: string; languages: PictureLanguages },
): RevisionPicture | null {
  return path
    ? { path, language: languages.get(toPictureKey({ mediaItemId, path })) ?? null }
    : null;
}

export function toRevisionRecord(
  { revision, title, actor }: RevisionRow,
  languages: PictureLanguages,
): RevisionRecord {
  const { seasonNumber, episodeNumber, reasonCode, reasonNote, valueAfter } = revision;
  const field = revision.field as FixFieldType;
  const isAfterOurs = valueAfter !== null;
  const before = revision.valueBefore;
  const after = isAfterOurs ? valueAfter : revision.sourceValue;
  const toText = (text: string | null): string | null =>
    isTextField(field) || isFactField(field) ? text : null;
  const toPicture = (path: string | null): RevisionPicture | null =>
    isPictureField(field) ? toRevisionPicture(path, { mediaItemId: title.id, languages }) : null;
  return {
    id: revision.id,
    seq: revision.seq,
    origin: revision.origin as RevisionOriginType,
    title,
    field,
    address:
      seasonNumber === null || episodeNumber === null ? null : { seasonNumber, episodeNumber },
    textBefore: toText(before),
    pictureBefore: toPicture(before),
    isBeforeOurs: revision.beforeOrigin === ValueOrigin.OVERRIDE,
    textAfter: toText(after),
    pictureAfter: toPicture(after),
    isAfterOurs,
    trailer: isTrailerField(field) ? describeTrailerRevision(revision) : null,
    still: isStillField(field) ? describeStillRevision(revision) : null,
    actor: actor && { ...actor, isProfilePublic: actor.isProfilePublic ?? false },
    reason:
      reasonCode === null && reasonNote === null
        ? null
        : { code: reasonCode as FixReasonType | null, note: reasonNote },
    isReverted: revision.supersededBySeq !== null,
    createdAt: revision.createdAt,
  };
}
