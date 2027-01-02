import type { TitleStill } from '@/modules/shared/contracts';

import { FixEntityKind, FixField } from '../constants/fix.constants';
import { OverrideState } from '../constants/override.constants';
import { HIDDEN_STILL, StillChangeKind } from '../constants/still.constants';
import type {
  ModeratedStill,
  ModeratedStills,
  RevisionStill,
  StillEdit,
} from '../entities/still.entity';
import type { StillOverride } from '../entities/stored-override.entity';

const ITEM_PREFIX = 'tmdb:';

export function toStillItemKey(path: string): string {
  return `${ITEM_PREFIX}${path}`;
}

export function toStillPath(itemKey: string): string {
  return itemKey.slice(ITEM_PREFIX.length);
}

export function toNewStillOverride({
  id,
  mediaItemId,
  path,
}: {
  id: string;
  mediaItemId: string;
  path: string;
}): StillOverride {
  return {
    id,
    mediaItemId,
    entityKind: FixEntityKind.MEDIA,
    field: FixField.MEDIA_STILLS,
    itemKey: toStillItemKey(path),
    address: null,
    anchor: null,
    state: OverrideState.RELEASED,
    value: null,
    sourceValue: null,
    sourceChangedAt: null,
    detachedAt: null,
    detachedReason: null,
    headSeq: 0,
  };
}

export function isStillHidden({ state }: Pick<StillOverride, 'state'>): boolean {
  return state === OverrideState.ACTIVE;
}

export function readStoredStill(override: StillOverride): string | null {
  return isStillHidden(override) ? HIDDEN_STILL : null;
}

export function listHiddenPaths(overrides: readonly StillOverride[]): string[] {
  return overrides.filter(isStillHidden).map(({ itemKey }) => toStillPath(itemKey));
}

export function isSameHiddenList(
  stored: readonly string[] | null,
  expected: readonly string[],
): boolean {
  const paths = new Set(stored);
  return paths.size === expected.length && expected.every((path) => paths.has(path));
}

export function arrangeStills(
  stills: readonly TitleStill[],
  edits: readonly StillEdit[],
  backdropPaths: readonly string[],
): ModeratedStills {
  const byPath = new Map(edits.map((edit) => [edit.path, edit]));
  const describe = (still: TitleStill): ModeratedStill => {
    const edit = byPath.get(still.path);
    return { ...still, headSeq: edit?.headSeq ?? 0, changedBy: edit?.changedBy ?? null };
  };
  const isHidden = ({ path }: TitleStill): boolean => byPath.get(path)?.isHidden ?? false;
  return {
    shown: stills
      .filter((still) => !isHidden(still) && !backdropPaths.includes(still.path))
      .map(describe),
    hidden: stills.filter(isHidden).map(describe),
  };
}

export function describeStillRevision({
  itemKey,
  valueAfter,
}: {
  itemKey: string;
  valueAfter: string | null;
}): RevisionStill {
  return {
    path: toStillPath(itemKey),
    kind: valueAfter === null ? StillChangeKind.RETURNED : StillChangeKind.HIDDEN,
  };
}
