import { LIBRARY_STATE, type LibraryState } from './person-library.constants';

export const KNOWN_TITLES_PER_PERSON = 2;

export const KNOWN_MATCH_ROW_LIMIT = 5000;

export const KNOWN_PEOPLE_LIBRARY_STATES: readonly LibraryState[] = [
  LIBRARY_STATE.WATCHING,
  LIBRARY_STATE.COMPLETED,
  LIBRARY_STATE.PAUSED,
  LIBRARY_STATE.CAUGHT_UP,
];
