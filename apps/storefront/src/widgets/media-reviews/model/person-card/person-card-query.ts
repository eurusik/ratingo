import { queryOptions } from '@tanstack/react-query';
import { usersApi } from '@/shared/api';

const PERSON_CARD_STALE_MS = 5 * 60_000;

export function personCardQuery(userId: string, mediaItemId: string, viewerId: string | null) {
  return queryOptions({
    queryKey: ['user-card', userId, mediaItemId, viewerId],
    queryFn: () => usersApi.getCard(userId, mediaItemId),
    staleTime: PERSON_CARD_STALE_MS,
  });
}
