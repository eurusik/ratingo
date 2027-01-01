import { ErrorCode, readApiError } from '@ratingo/web-core/api';
import { moderationApi, type DirectFixRequest, type FixField, type SavedFix } from '@/shared/api';

const TEXT_PROBLEMS = ['empty', 'too_long', 'has_contacts', 'not_clearable'] as const;
const PICTURE_PROBLEMS = [
  'image_unknown',
  'image_not_ready',
  'language_blocked',
  'language_required',
] as const;

const GONE_PROBLEMS: readonly string[] = [
  'image_unknown',
  'image_not_ready',
] satisfies (typeof PICTURE_PROBLEMS)[number][];

const FACT_PROBLEMS = [
  'bad_date',
  'date_out_of_range',
  'year_not_past',
  'bad_number',
  'bad_choice',
] as const;

export type TextProblem = (typeof TEXT_PROBLEMS)[number];
export type FactProblem = (typeof FACT_PROBLEMS)[number];
export type ValueProblem = TextProblem | FactProblem;
export type PictureProblem = (typeof PICTURE_PROBLEMS)[number];

interface InvalidValue {
  field: FixField;
  problem: ValueProblem | PictureProblem;
}

export type PublishOutcome =
  | { kind: 'published'; saved: SavedFix[] }
  | { kind: 'valueChanged' }
  | { kind: 'episodeMoved' }
  | ({ kind: 'invalid' } & InvalidValue);

export function isTextProblem(problem: string): problem is TextProblem {
  return TEXT_PROBLEMS.some((known) => known === problem);
}

export function isValueProblem(problem: string): problem is ValueProblem {
  return isTextProblem(problem) || FACT_PROBLEMS.some((known) => known === problem);
}

export function isPictureProblem(problem: string): problem is PictureProblem {
  return PICTURE_PROBLEMS.some((known) => known === problem);
}

export function isGonePicture(problem: PictureProblem): boolean {
  return GONE_PROBLEMS.includes(problem);
}

function invalidValueIn(details: unknown): InvalidValue | null {
  const { field, problem } = (details ?? {}) as { field?: FixField; problem?: string };
  if (!field || !problem) return null;
  return isValueProblem(problem) || isPictureProblem(problem) ? { field, problem } : null;
}

export async function publishFix(request: DirectFixRequest): Promise<PublishOutcome> {
  try {
    const { changes } = await moderationApi.publish(request);
    return { kind: 'published', saved: changes };
  } catch (error) {
    const failure = await readApiError(error);
    if (failure?.code === ErrorCode.VALUE_CHANGED) return { kind: 'valueChanged' };
    if (failure?.code === ErrorCode.TARGET_CHANGED) return { kind: 'episodeMoved' };
    const invalid =
      failure?.code === ErrorCode.INVALID_FIX_VALUE ? invalidValueIn(failure.details) : null;
    if (invalid) return { kind: 'invalid', ...invalid };
    console.error('Publishing a fix failed', { mediaItemId: request.mediaItemId, error });
    throw error;
  }
}
