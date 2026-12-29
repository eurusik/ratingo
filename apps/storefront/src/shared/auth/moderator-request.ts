'use client';

import { useCallback } from 'react';
import { ErrorCode, getApiErrorCode } from '@ratingo/web-core/api';
import { useAuth } from '@ratingo/web-core/auth';

export type ModeratorRequest = <T>(request: () => Promise<T>) => Promise<T>;

export function useModeratorRequest(): ModeratorRequest {
  const { refreshUser } = useAuth();

  return useCallback(
    async <T>(request: () => Promise<T>) => {
      try {
        return await request();
      } catch (error) {
        const code = await getApiErrorCode(error);
        if (code === ErrorCode.MODERATION_ACCESS_REQUIRED) await refreshUser();
        throw error;
      }
    },
    [refreshUser],
  );
}
