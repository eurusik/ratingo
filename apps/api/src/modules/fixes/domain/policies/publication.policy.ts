import {
  AnchorVerdict,
  DetachReason,
  OverrideState,
  RevisionOrigin,
  ValueOrigin,
  type AnchorVerdictType,
} from '../constants/override.constants';
import type { OverrideRevision } from '../entities/override-revision.entity';
import type {
  EpisodeTextOverride,
  MediaTextOverride,
  StoredOverride,
} from '../entities/stored-override.entity';

import { isSameFixValue } from './fix-field.registry';
import { isLeftoverText, takeOffOurText } from './source-text.policy';
import { toMoveRevision } from './source-write.policy';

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
  const { target, current, currentVerdict, value, actorId } = publication;
  const isSameEpisode = current !== null && currentVerdict !== AnchorVerdict.MISMATCH;
  const { displaced, revisions, storedText } = isSameEpisode
    ? { displaced: null, revisions: [], storedText: publication.storedText }
    : displace(publication);
  const row = isSameEpisode ? current : toNewOverride(target);

  if (isAlreadyDone(row, storedText, value)) {
    return displaced && { displaced, published: null, revisions, text: storedText };
  }

  const isOurs = row.state === OverrideState.ACTIVE;
  const sourceValue = findSourceValue(row, storedText);
  const published: StoredOverride = {
    ...row,
    state: value === null ? OverrideState.RELEASED : OverrideState.ACTIVE,
    value,
    sourceValue,
    sourceChangedAt: null,
    headSeq: row.headSeq + 1,
  };
  const revision: OverrideRevision = {
    overrideId: row.id,
    mediaItemId: row.mediaItemId,
    field: row.field,
    address: row.address,
    seq: published.headSeq,
    valueBefore: isOurs ? row.value : storedText,
    beforeOrigin: isOurs ? ValueOrigin.OVERRIDE : ValueOrigin.SOURCE,
    valueAfter: value,
    sourceValue,
    origin: RevisionOrigin.DIRECT,
    actorId,
  };
  return {
    displaced,
    published,
    revisions: [...revisions, revision],
    text: value ?? sourceValue,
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

function findSourceValue(row: StoredOverride, storedText: string | null): string | null {
  return row.state === OverrideState.ACTIVE && row.value !== null
    ? takeOffOurText({ ...row, value: row.value }, storedText).sourceValue
    : storedText;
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
