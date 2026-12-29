import { queryOptions } from '@tanstack/react-query';
import { usersApi } from '@/shared/api';

const USER_CARD_STALE_MS = 5 * 60_000;

export function userCardQuery(
  userId: string,
  mediaItemId: string | undefined,
  viewerId: string | undefined,
) {
  return queryOptions({
    queryKey: ['user-card', userId, mediaItemId, viewerId],
    queryFn: () => usersApi.getCard(userId, mediaItemId),
    staleTime: USER_CARD_STALE_MS,
  });
}
