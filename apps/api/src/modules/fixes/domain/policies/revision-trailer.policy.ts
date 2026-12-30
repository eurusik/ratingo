import { TrailerChangeKind, type TrailerChangeKindType } from '../constants/trailer.constants';
import type { LoggedTrailer, RevisionTrailer, TrailerValue } from '../entities/trailer.entity';

import { toYoutubeKey } from './trailer-list.policy';
import { decodeTrailer } from './trailer-value.policy';

export interface LoggedTrailerValues {
  itemKey: string;
  valueBefore: string | null;
  valueAfter: string | null;
  sourceValue: string | null;
}

export function describeTrailerRevision({
  itemKey,
  valueBefore,
  valueAfter,
  sourceValue,
}: LoggedTrailerValues): RevisionTrailer {
  const before = decodeTrailer(valueBefore);
  const after = decodeTrailer(valueAfter);
  return {
    key: toYoutubeKey(itemKey),
    kind: after ? findKind(before, after) : TrailerChangeKind.RETURNED,
    before: before && toLoggedTrailer(before),
    after: toLoggedTrailerOf(valueAfter ?? sourceValue),
  };
}

export function toLoggedTrailerOf(encoded: string | null): LoggedTrailer | null {
  const trailer = decodeTrailer(encoded);
  return trailer && toLoggedTrailer(trailer);
}

function findKind(before: TrailerValue | null, after: TrailerValue): TrailerChangeKindType {
  if (after.isAdded && !before?.isAdded) return TrailerChangeKind.ADDED;
  if (before?.isHidden === after.isHidden) return TrailerChangeKind.EDITED;
  return after.isHidden ? TrailerChangeKind.HIDDEN : TrailerChangeKind.SHOWN;
}

function toLoggedTrailer({ name, language, isHidden }: TrailerValue): LoggedTrailer {
  return { name, language, isHidden };
}
