export const MY_PEOPLE_KEY = ['my-people'] as const;

export function followedPersonIdsKey(userId: string | null) {
  return [...MY_PEOPLE_KEY, userId, 'ids'] as const;
}

export function followedPeopleKey(userId: string | null) {
  return [...MY_PEOPLE_KEY, userId, 'followed'] as const;
}

export function personFollowKey(userId: string | null, tmdbId: number) {
  return [...MY_PEOPLE_KEY, userId, 'follow', tmdbId] as const;
}
