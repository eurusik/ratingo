import { MediaType } from '@/common/enums/media-type.enum';

export const LIBRARY_STATE = {
  WATCHING: 'watching',
  COMPLETED: 'completed',
  PLANNED: 'planned',
  DROPPED: 'dropped',
  PAUSED: 'paused',
  CAUGHT_UP: 'caught_up',
} as const;

export type LibraryState = (typeof LIBRARY_STATE)[keyof typeof LIBRARY_STATE];

export const SEEN_LIBRARY_STATES: Readonly<Record<MediaType, readonly LibraryState[]>> = {
  [MediaType.MOVIE]: [LIBRARY_STATE.COMPLETED],
  [MediaType.SHOW]: [LIBRARY_STATE.COMPLETED, LIBRARY_STATE.CAUGHT_UP],
};

export const NEXT_TO_WATCH_EXCLUDED_STATE = LIBRARY_STATE.DROPPED;

export const NEXT_TO_WATCH_START_ORDER = {
  PLANNED: 0,
  NOT_STARTED: 1,
  WATCHING: 2,
} as const;

export const UPCOMING_CANDIDATE_LIMIT = 2000;
