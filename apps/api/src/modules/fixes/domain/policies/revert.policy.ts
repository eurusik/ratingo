import type { FixStateType } from '../constants/fix.constants';
import { OverrideState, RevisionOrigin } from '../constants/override.constants';
import type { RevisionReason } from '../entities/override-revision.entity';
import type { StoredOverride } from '../entities/stored-override.entity';
import { FixConflict, FixConflictError } from '../errors/fix.errors';

import { FixEvent, isOwnDirectFix, nextFixState, type DecidedFix } from './fix-transition.policy';
import {
  isValueChange,
  planRewind,
  type Rewind,
  type RevisionLink,
} from './revision-history.policy';
import { changeValue, type ChangedValue } from './value-change.policy';

export interface RevertibleChange extends RevisionLink {
  replacedText: string | null;
}

export interface Revert<Override extends StoredOverride = StoredOverride> {
  override: Override;
  storedText: string | null;
  history: readonly RevertibleChange[];
  seq: number;
  expectedHeadSeq: number;
  actorId: string;
  reason: RevisionReason;
}

export interface RevertPlan<
  Override extends StoredOverride = StoredOverride,
> extends ChangedValue<Override> {
  rewind: Rewind;
}

export interface RewoundFix {
  id: string;
  state: FixStateType;
  isOwn: boolean;
}

export function planRevert<Override extends StoredOverride>(
  revert: Revert<Override>,
): RevertPlan<Override> {
  const { override, storedText, history, seq, actorId, reason } = revert;
  if (override.headSeq !== revert.expectedHeadSeq) {
    throw new FixConflictError(FixConflict.HISTORY_CHANGED);
  }
  const target = history.find((change) => change.seq === seq);
  if (!target || !isValueChange(target) || override.state === OverrideState.ARCHIVED) {
    throw new FixConflictError(FixConflict.CANNOT_REVERT);
  }
  const rewind = planRewind(history, seq);
  if (rewind === null) throw new FixConflictError(FixConflict.ALREADY_REVERTED);
  const changed = changeValue(override, storedText, {
    value: target.replacedText,
    origin: RevisionOrigin.REVERT,
    actorId,
    fixId: null,
    reason,
    restoresBeforeSeq: seq,
  });
  return { ...changed, rewind };
}

export function decideRewoundFix(
  fix: DecidedFix & { id: string },
  {
    isCancelled,
    actorId,
    reason,
  }: { isCancelled: boolean; actorId: string; reason: RevisionReason },
): RewoundFix {
  const state = nextFixState(
    fix,
    isCancelled ? { event: FixEvent.REVERT, actorId, reason } : { event: FixEvent.RESTORE },
  );
  return { id: fix.id, state, isOwn: isOwnDirectFix(fix, actorId) };
}
