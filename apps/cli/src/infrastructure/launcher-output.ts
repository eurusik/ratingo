import { type RestoreOutcome } from '../domain/install';

const SETUP_PHASE = 'setup';
const RESTORE_APPLIED = 'restore.applied';
const RESTORE_FAILED = 'restore.failed';

const recordsIn = (logs: string): Array<Record<string, unknown>> =>
  logs.split('\n').flatMap((line) => {
    if (!line.startsWith('{')) return [];
    try {
      const record: unknown = JSON.parse(line);
      return typeof record === 'object' && record !== null && !Array.isArray(record)
        ? [record as Record<string, unknown>]
        : [];
    } catch {
      return [];
    }
  });

export const setupCodeIn = (logs: string): string | null =>
  recordsIn(logs)
    .map((record) => record.setup_code)
    .filter((code): code is string => typeof code === 'string' && code !== '')
    .pop() ?? null;

export const isSetupStatus = (statusBody: string): boolean =>
  recordsIn(statusBody).some((record) => record.phase === SETUP_PHASE);

export const restoreOutcomeIn = (logs: string): RestoreOutcome => {
  const outcome = recordsIn(logs)
    .filter((record) => record.message === RESTORE_APPLIED || record.message === RESTORE_FAILED)
    .pop();
  if (!outcome) return { status: 'unclear' };
  if (outcome.message === RESTORE_FAILED) return { status: 'failed' };
  const previous = outcome.previous_data;
  return { status: 'applied', previousData: typeof previous === 'string' ? previous : null };
};
