import { OverrideState, RevisionOrigin } from '../constants/override.constants';
import type { RevisionDetails } from '../entities/revision-record.entity';
import type { OverrideHistory } from '../repositories/revision-log.repository.interface';

import { FIX_FIELDS } from './fix-field.registry';
import { isOwnDirectFix } from './fix-transition.policy';
import { planRewind } from './revision-history.policy';

export function describeRevision(
  { state, headSeq, sourcePicture, sourceTrailer, changes }: OverrideHistory,
  revisionId: string,
  readerId: string,
): RevisionDetails | null {
  const target = changes.find(({ record }) => record.id === revisionId);
  if (!target) return null;
  const rewind = state === OverrideState.ARCHIVED ? null : planRewind(changes, target.seq);
  const cancelled = changes.filter(({ seq }) => rewind?.cancelledSeqs.includes(seq));
  const { field, isBeforeOurs, pictureBefore, trailer } = target.record;
  return {
    revision: target.record,
    headSeq,
    laterChanges: cancelled
      .filter(({ seq, origin }) => seq > target.seq && origin !== RevisionOrigin.REVERT)
      .map(({ record }) => record),
    canRevert: rewind !== null,
    needsReason: cancelled.some(({ fix }) => fix !== null && !isOwnDirectFix(fix, readerId)),
    allowedReasons: FIX_FIELDS[field].reasons,
    restoredPicture: isBeforeOurs ? pictureBefore : sourcePicture,
    restoredTrailer: isBeforeOurs ? (trailer?.before ?? null) : sourceTrailer,
  };
}
