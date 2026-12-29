import { ErrorCode, readApiError } from '@ratingo/web-core/api';
import { moderationApi, type DirectFixRequest, type FixField, type SavedFix } from '@/shared/api';

const VALUE_PROBLEMS = ['empty', 'too_long', 'has_contacts', 'not_clearable'] as const;

export type ValueProblem = (typeof VALUE_PROBLEMS)[number];

export type PublishOutcome =
  | { kind: 'published'; saved: SavedFix[] }
  | { kind: 'textChanged' }
  | { kind: 'episodeMoved' }
  | { kind: 'invalid'; field: FixField; problem: ValueProblem };

function invalidValueIn(details: unknown): { field: FixField; problem: ValueProblem } | null {
  const { field, problem } = (details ?? {}) as { field?: FixField; problem?: string };
  const known = VALUE_PROBLEMS.find((candidate) => candidate === problem);
  return field && known ? { field, problem: known } : null;
}

export async function publishFix(request: DirectFixRequest): Promise<PublishOutcome> {
  try {
    const { changes } = await moderationApi.publish(request);
    return { kind: 'published', saved: changes };
  } catch (error) {
    const failure = await readApiError(error);
    if (failure?.code === ErrorCode.VALUE_CHANGED) return { kind: 'textChanged' };
    if (failure?.code === ErrorCode.TARGET_CHANGED) return { kind: 'episodeMoved' };
    const invalid =
      failure?.code === ErrorCode.INVALID_FIX_VALUE ? invalidValueIn(failure.details) : null;
    if (invalid) return { kind: 'invalid', ...invalid };
    console.error('Publishing a fix failed', { mediaItemId: request.mediaItemId, error });
    throw error;
  }
}
