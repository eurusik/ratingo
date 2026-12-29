import {
  AnchorVerdict,
  DetachReason,
  OverrideState,
  RevisionOrigin,
  type AnchorVerdictType,
} from '../constants/override.constants';
import type { OverrideRevision } from '../entities/override-revision.entity';
import type {
  EpisodeTextOverride,
  MediaTextOverride,
  StoredOverride,
} from '../entities/stored-override.entity';

import { isSameFixValue } from './fix-field.registry';
import { isLeftoverText } from './source-text.policy';
import { toMoveRevision } from './source-write.policy';
import { changeValue } from './value-change.policy';

type TargetKey = 'id' | 'mediaItemId' | 'entityKind' | 'field' | 'address' | 'anchor';

export type PublicationTarget =
  Pick<MediaTextOverride, TargetKey> | Pick<EpisodeTextOverride, TargetKey>;

export interface Publication {
  target: PublicationTarget;
  current: StoredOverride | null;
  currentVerdict: AnchorVerdictType;
  storedText: string | null;
  value: string | null;
  actorId: string;
  fixId: string;
  now: Date;
}

export interface PublicationPlan {
  displaced: StoredOverride | null;
  published: StoredOverride | null;
  revisions: OverrideRevision[];
  text: string | null;
}

interface Displacement {
  displaced: StoredOverride | null;
  revisions: OverrideRevision[];
  storedText: string | null;
}

export function planPublication(publication: Publication): PublicationPlan | null {
  const { target, current, currentVerdict, value, actorId, fixId } = publication;
  const isSameEpisode = current !== null && currentVerdict !== AnchorVerdict.MISMATCH;
  const { displaced, revisions, storedText } = isSameEpisode
    ? { displaced: null, revisions: [], storedText: publication.storedText }
    : displace(publication);
  const row = isSameEpisode ? current : toNewOverride(target);

  if (isAlreadyDone(row, storedText, value)) {
    return displaced && { displaced, published: null, revisions, text: storedText };
  }

  const { override, revision, text } = changeValue(row, storedText, {
    value,
    origin: RevisionOrigin.DIRECT,
    actorId,
    fixId,
    reason: null,
    restoresBeforeSeq: null,
  });
  return {
    displaced,
    published: override,
    revisions: [...revisions, revision],
    text,
  };
}

function isAlreadyDone(
  { field, state, value: ours }: StoredOverride,
  storedText: string | null,
  value: string | null,
): boolean {
  const isShown = isSameFixValue(field, storedText, value);
  return state === OverrideState.ACTIVE
    ? isShown && isSameFixValue(field, ours, value)
    : isShown || value === null;
}

function toNewOverride(target: PublicationTarget): StoredOverride {
  return {
    ...target,
    state: OverrideState.RELEASED,
    value: null,
    sourceValue: null,
    sourceChangedAt: null,
    detachedAt: null,
    detachedReason: null,
    headSeq: 0,
  };
}

function displace({ current, storedText, now }: Publication): Displacement {
  if (current === null) return { displaced: null, revisions: [], storedText };
  const textOfThisEpisode = isLeftoverText(storedText, current) ? null : storedText;
  if (current.state !== OverrideState.ACTIVE) {
    return {
      displaced: { ...current, state: OverrideState.ARCHIVED },
      revisions: [],
      storedText: textOfThisEpisode,
    };
  }
  const displaced: StoredOverride = {
    ...current,
    state: OverrideState.DETACHED,
    detachedAt: now,
    detachedReason: DetachReason.ANCHOR_MISMATCH,
    headSeq: current.headSeq + 1,
  };
  return {
    displaced,
    revisions: [toMoveRevision(displaced, RevisionOrigin.DETACH)],
    storedText: textOfThisEpisode,
  };
}
