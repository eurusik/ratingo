import { ErrorCode, getApiErrorCode, isNotFoundError } from '@ratingo/web-core/api';
import { moderationApi, type TitleRefresh, type TitleRefreshStatus } from '@/shared/api';
import type { ModeratorRequest } from '@/shared/auth';

export type RefreshOutcome = Exclude<TitleRefreshStatus, 'running'> | 'no_access';

const CHECK_MS = 1200;
const CHECK_LIMIT = 250;
const FAILED_CHECKS_LIMIT = 5;

const pause = () => new Promise<void>((resolve) => setTimeout(resolve, CHECK_MS));

async function isFinal(error: unknown): Promise<boolean> {
  if (await isNotFoundError(error)) return true;
  return (await getApiErrorCode(error)) === ErrorCode.MODERATION_ACCESS_REQUIRED;
}

async function untilFinished(
  started: TitleRefresh,
  asModerator: ModeratorRequest,
): Promise<RefreshOutcome> {
  let { status } = started;
  let failedInARow = 0;
  for (let check = 0; status === 'running' && check < CHECK_LIMIT; check += 1) {
    await pause();
    try {
      ({ status } = await asModerator(() => moderationApi.getTitleRefresh(started.refreshId)));
      failedInARow = 0;
    } catch (error) {
      failedInARow += 1;
      if (failedInARow === FAILED_CHECKS_LIMIT || (await isFinal(error))) throw error;
    }
  }
  if (status !== 'running') return status;
  throw new Error('The refresh is still running after the last check');
}

export async function followRefresh(
  mediaItemId: string,
  asModerator: ModeratorRequest,
): Promise<RefreshOutcome> {
  try {
    const started = await asModerator(() => moderationApi.startTitleRefresh(mediaItemId));
    return await untilFinished(started, asModerator);
  } catch (error) {
    if ((await getApiErrorCode(error)) === ErrorCode.MODERATION_ACCESS_REQUIRED) return 'no_access';
    console.error('Refreshing a title failed', { mediaItemId, error });
    return 'failed';
  }
}
