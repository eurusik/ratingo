import type * as schema from '@/database/schema';
import type { FixFieldType, FixReasonType } from '@/modules/fixes/domain/constants/fix.constants';
import {
  ValueOrigin,
  type RevisionOriginType,
} from '@/modules/fixes/domain/constants/override.constants';
import type {
  RevisionActor,
  RevisionRecord,
  RevisionTitle,
} from '@/modules/fixes/domain/entities/revision-record.entity';

interface RevisionRow {
  revision: typeof schema.catalogRevisions.$inferSelect;
  title: RevisionTitle;
  actor: (Omit<RevisionActor, 'isProfilePublic'> & { isProfilePublic: boolean | null }) | null;
}

export function toRevisionRecord({ revision, title, actor }: RevisionRow): RevisionRecord {
  const { seasonNumber, episodeNumber, reasonCode, reasonNote, valueAfter } = revision;
  const isAfterOurs = valueAfter !== null;
  return {
    id: revision.id,
    seq: revision.seq,
    origin: revision.origin as RevisionOriginType,
    title,
    field: revision.field as FixFieldType,
    address:
      seasonNumber === null || episodeNumber === null ? null : { seasonNumber, episodeNumber },
    textBefore: revision.valueBefore,
    isBeforeOurs: revision.beforeOrigin === ValueOrigin.OVERRIDE,
    textAfter: isAfterOurs ? valueAfter : revision.sourceValue,
    isAfterOurs,
    actor: actor && { ...actor, isProfilePublic: actor.isProfilePublic ?? false },
    reason:
      reasonCode === null && reasonNote === null
        ? null
        : { code: reasonCode as FixReasonType | null, note: reasonNote },
    isReverted: revision.supersededBySeq !== null,
    createdAt: revision.createdAt,
  };
}
