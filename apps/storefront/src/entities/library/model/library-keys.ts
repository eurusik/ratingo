export const LIBRARY_QUERY_KEY = ['library'] as const;

export const MAX_IDS_PER_REQUEST = 100;

export function saveStatusKey(mediaItemId: string) {
  return [...LIBRARY_QUERY_KEY, 'save-status', mediaItemId] as const;
}

export function viewerMarkKey(mediaItemId: string) {
  return [...LIBRARY_QUERY_KEY, 'viewer-mark', mediaItemId] as const;
}

export function mediaStateKey(mediaItemId: string) {
  return [...LIBRARY_QUERY_KEY, 'media-state', mediaItemId] as const;
}

export const LIBRARY_LISTS_KEY = [...LIBRARY_QUERY_KEY, 'lists'] as const;

export function viewingsKey(mediaItemId: string) {
  return [...LIBRARY_LISTS_KEY, 'viewings', mediaItemId] as const;
}

const LIBRARY_SEARCH_PART = 'search';

export function librarySearchKeyPart(term: string | undefined): readonly string[] {
  return term === undefined ? [] : [LIBRARY_SEARCH_PART, term];
}

export function isLibrarySearchKey(queryKey: readonly unknown[]): boolean {
  return queryKey.includes(LIBRARY_SEARCH_PART);
}

export const LIBRARY_COUNTS_KEY = [...LIBRARY_QUERY_KEY, 'counts'] as const;

export const KNOWN_PEOPLE_KEY = [...LIBRARY_QUERY_KEY, 'known-people'] as const;

export function knownPeopleKey(userId: string, mediaItemId: string) {
  return [...KNOWN_PEOPLE_KEY, userId, mediaItemId] as const;
}
