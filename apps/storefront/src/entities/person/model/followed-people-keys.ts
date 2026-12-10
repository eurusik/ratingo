export const MY_PEOPLE_KEY = ['my-people'] as const;

export function followedPersonIdsKey(userId: string | null) {
  return [...MY_PEOPLE_KEY, userId, 'ids'] as const;
}

export function followedPeopleKey(userId: string | null) {
  return [...MY_PEOPLE_KEY, userId, 'followed'] as const;
}
