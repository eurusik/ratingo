export const MY_PEOPLE_KEY = ['my-people'] as const;

export const FOLLOWED_PERSON_IDS_KEY = [...MY_PEOPLE_KEY, 'ids'] as const;

export const FOLLOWED_PEOPLE_KEY = [...MY_PEOPLE_KEY, 'followed'] as const;

export function personFollowKey(tmdbId: number) {
  return [...MY_PEOPLE_KEY, 'follow', tmdbId] as const;
}
