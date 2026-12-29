import type { components } from '@ratingo/api-contract';
import { apiGet } from '@ratingo/web-core/api';

export type UserCard = components['schemas']['UserCardDto'];

export const usersApi = {
  getCard(userId: string, mediaItemId?: string): Promise<UserCard> {
    return apiGet<UserCard>(`users/${userId}/card`, {
      searchParams: mediaItemId ? { mediaItemId } : undefined,
    });
  },
} as const;
