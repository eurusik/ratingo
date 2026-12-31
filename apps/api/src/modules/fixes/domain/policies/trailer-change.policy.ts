import { FixEntityKind, FixField } from '../constants/fix.constants';
import { OverrideState } from '../constants/override.constants';
import { MAX_SHOWN_TRAILERS, TrailerAction, TrailerStatus } from '../constants/trailer.constants';
import type { TrailerStatusType } from '../constants/trailer.constants';
import type { TrailerOverride } from '../entities/stored-override.entity';
import type { SourceVideo, TrailerText, TrailerValue } from '../entities/trailer.entity';
import {
  FixConflict,
  FixConflictError,
  FixValueProblem,
  InvalidFixValueError,
  type FixValueProblemType,
} from '../errors/fix.errors';

import {
  findSourceVideo,
  isSameText,
  materializeTrailers,
  readSourceTrailer,
  toTrailerItemKey,
  toYoutubeKey,
  type TrailerSources,
} from './trailer-list.policy';

export type TrailerChange =
  | { action: typeof TrailerAction.ADD | typeof TrailerAction.EDIT; text: TrailerText }
  | { action: typeof TrailerAction.HIDE | typeof TrailerAction.SHOW };

export interface CurrentTrailer {
  status: TrailerStatusType;
  value: TrailerValue | null;
}

export function findTrailer(
  { source, edits }: Pick<TrailerSources, 'source' | 'edits'>,
  key: string,
): CurrentTrailer {
  const edit = edits.get(key);
  const video = findSourceVideo(source, key);
  const value =
    edit ??
    (video && { isAdded: false, isHidden: false, name: video.name, language: video.language });
  if (!value || (!value.isAdded && !video)) return { status: TrailerStatus.NEW, value: null };
  return { status: value.isHidden ? TrailerStatus.HIDDEN : TrailerStatus.SHOWN, value };
}

export function planTrailerChange(
  sources: TrailerSources,
  key: string,
  change: TrailerChange,
): TrailerValue | null {
  const { status, value } = findTrailer(sources, key);
  if (value === null) {
    if (change.action !== TrailerAction.ADD) throw refuse(FixValueProblem.TRAILER_UNKNOWN);
    if (isFull(sources)) throw refuse(FixValueProblem.TRAILER_LIMIT);
    return { ...change.text, isAdded: true, isHidden: false };
  }
  const isHidden = status === TrailerStatus.HIDDEN;
  switch (change.action) {
    case TrailerAction.ADD:
      throw refuse(isHidden ? FixValueProblem.TRAILER_HIDDEN : FixValueProblem.TRAILER_EXISTS);
    case TrailerAction.EDIT:
      if (isHidden) throw refuse(FixValueProblem.TRAILER_HIDDEN);
      return isSameText(value, change.text) ? null : { ...value, ...change.text };
    case TrailerAction.HIDE:
      return isHidden ? null : { ...value, isHidden: true };
    case TrailerAction.SHOW:
      if (!isHidden) return null;
      if (isFull(sources)) throw refuse(FixValueProblem.TRAILER_LIMIT);
      return { ...value, isHidden: false };
  }
}

export function requireRoomForReturned(
  before: TrailerSources,
  after: TrailerSources,
  key: string,
): void {
  const wasShown = findTrailer(before, key).status === TrailerStatus.SHOWN;
  const isShown = findTrailer(after, key).status === TrailerStatus.SHOWN;
  if (!wasShown && isShown && isFull(before)) {
    throw new FixConflictError(FixConflict.CANNOT_REVERT, FixValueProblem.TRAILER_LIMIT);
  }
}

export function toNewTrailerOverride({
  id,
  mediaItemId,
  key,
}: {
  id: string;
  mediaItemId: string;
  key: string;
}): TrailerOverride {
  return {
    id,
    mediaItemId,
    entityKind: FixEntityKind.MEDIA,
    field: FixField.MEDIA_VIDEOS,
    itemKey: toTrailerItemKey(key),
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

export function followSource(
  override: TrailerOverride,
  source: readonly SourceVideo[],
): TrailerOverride {
  const sourceValue = readSourceTrailer(source, toYoutubeKey(override.itemKey));
  return { ...override, sourceValue: sourceValue ?? override.sourceValue };
}

export function readStoredTrailer(
  { state, value, itemKey }: TrailerOverride,
  source: readonly SourceVideo[],
): string | null {
  return state === OverrideState.ACTIVE ? value : readSourceTrailer(source, toYoutubeKey(itemKey));
}

function isFull(sources: TrailerSources): boolean {
  return materializeTrailers(sources).length >= MAX_SHOWN_TRAILERS;
}

function refuse(problem: FixValueProblemType): InvalidFixValueError {
  return new InvalidFixValueError(FixField.MEDIA_VIDEOS, problem);
}
