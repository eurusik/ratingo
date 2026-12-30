import { OverrideState, ValueOrigin } from '../constants/override.constants';
import type { OverrideRevision } from '../entities/override-revision.entity';
import type { StoredOverride } from '../entities/stored-override.entity';

import { takeOffOurText } from './source-text.policy';

export type ValueChange = Pick<
  OverrideRevision,
  'origin' | 'actorId' | 'fixId' | 'reason' | 'restoresBeforeSeq'
> & { value: string | null };

export interface ChangedValue<Override extends StoredOverride = StoredOverride> {
  override: Override;
  revision: OverrideRevision;
  text: string | null;
}

export function changeValue<Override extends StoredOverride>(
  row: Override,
  storedText: string | null,
  { value, ...change }: ValueChange,
): ChangedValue<Override> {
  const isOurs = row.value !== null;
  const sourceValue = findSourceValue(row, storedText);
  const override: Override = {
    ...row,
    state: findNextState(row, value),
    value,
    sourceValue,
    sourceChangedAt: null,
    headSeq: row.headSeq + 1,
  };
  const revision: OverrideRevision = {
    ...change,
    overrideId: row.id,
    mediaItemId: row.mediaItemId,
    field: row.field,
    address: row.address,
    itemKey: row.itemKey,
    seq: override.headSeq,
    valueBefore: isOurs ? row.value : storedText,
    beforeOrigin: isOurs ? ValueOrigin.OVERRIDE : ValueOrigin.SOURCE,
    valueAfter: value,
    sourceValue,
  };
  return { override, revision, text: value ?? sourceValue };
}

function findNextState(row: StoredOverride, value: string | null): StoredOverride['state'] {
  if (row.state === OverrideState.DETACHED) {
    return value === null ? OverrideState.ARCHIVED : OverrideState.DETACHED;
  }
  return value === null ? OverrideState.RELEASED : OverrideState.ACTIVE;
}

function findSourceValue(row: StoredOverride, storedText: string | null): string | null {
  if (row.state === OverrideState.DETACHED) return row.sourceValue;
  return row.value === null
    ? storedText
    : takeOffOurText({ ...row, value: row.value }, storedText).sourceValue;
}
