import { ErrorCode, readApiError } from '@ratingo/web-core/api';
import { moderationApi, type StillFixRequest, type StillFixResult } from '@/shared/api';

export type StillOutcome =
  ({ kind: 'saved' } & StillFixResult) | { kind: 'changedByOther' } | { kind: 'gone' };

export async function publishStill(request: StillFixRequest): Promise<StillOutcome> {
  try {
    return { kind: 'saved', ...(await moderationApi.publishStill(request)) };
  } catch (error) {
    const failure = await readApiError(error);
    if (failure?.code === ErrorCode.HISTORY_CHANGED) return { kind: 'changedByOther' };
    if (failure?.code === ErrorCode.INVALID_FIX_VALUE) return { kind: 'gone' };
    const { mediaItemId, path, isHidden } = request;
    console.error('Changing a still failed', { mediaItemId, path, isHidden, error });
    throw error;
  }
}
