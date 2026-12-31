import { ErrorCode, readApiError } from '@ratingo/web-core/api';
import { moderationApi, type TrailerFixRequest, type TrailerFixResult } from '@/shared/api';

const LINK_PROBLEMS = ['not_youtube_link', 'no_video_in_link', 'video_unavailable'] as const;
const CHANGE_PROBLEMS = [
  'trailer_exists',
  'trailer_hidden',
  'trailer_limit',
  'trailer_unknown',
  'language_required',
  'language_blocked',
  'empty',
  'too_long',
] as const;

export type LinkProblem = (typeof LINK_PROBLEMS)[number];
export type TrailerProblem = LinkProblem | (typeof CHANGE_PROBLEMS)[number];

export type TrailerOutcome =
  | ({ kind: 'saved' } & TrailerFixResult)
  | { kind: 'changedByOther' }
  | { kind: 'refused'; problem: TrailerProblem };

export function isLinkProblem(problem: string | undefined): problem is LinkProblem {
  return LINK_PROBLEMS.some((known) => known === problem);
}

function isTrailerProblem(problem: string | undefined): problem is TrailerProblem {
  return isLinkProblem(problem) || CHANGE_PROBLEMS.some((known) => known === problem);
}

export async function readTrailerProblem(error: unknown): Promise<TrailerProblem | null> {
  const failure = await readApiError(error);
  if (failure?.code !== ErrorCode.INVALID_FIX_VALUE) return null;
  const { problem } = (failure.details ?? {}) as { problem?: string };
  return isTrailerProblem(problem) ? problem : null;
}

export async function publishTrailer(request: TrailerFixRequest): Promise<TrailerOutcome> {
  try {
    return { kind: 'saved', ...(await moderationApi.publishTrailer(request)) };
  } catch (error) {
    if ((await readApiError(error))?.code === ErrorCode.HISTORY_CHANGED) {
      return { kind: 'changedByOther' };
    }
    const problem = await readTrailerProblem(error);
    if (problem) return { kind: 'refused', problem };
    const { mediaItemId, key, action } = request;
    console.error('Changing a trailer failed', { mediaItemId, key, action, error });
    throw error;
  }
}
