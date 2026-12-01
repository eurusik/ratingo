export const SETUP_FIELDS = [
  'setupCode',
  'tmdbApiKey',
  'siteUrl',
  'traktClientId',
  'omdbApiKey',
  'mdblistApiKey',
] as const;

export type SetupFieldName = (typeof SETUP_FIELDS)[number];

export type SetupForm = Record<SetupFieldName, string>;

export const SETUP_PROBLEMS = [
  'wrong_code',
  'tmdb_key_missing',
  'site_url_invalid',
  'tmdb_key_rejected',
  'tmdb_unreachable',
  'too_many_attempts',
  'setup_busy',
  'setup_failed',
] as const;

export type SetupProblem = (typeof SETUP_PROBLEMS)[number];

export const SETUP_PHASES = ['setup', 'starting'] as const;

export type SetupPhase = (typeof SETUP_PHASES)[number];

export type LauncherStatus = SetupPhase | 'site_ready' | 'unreachable';

const STATUS_PATH = '/setup/status';
const SUBMIT_PATH = '/setup';
const CHECK_PATH = '/setup/check';
const NOT_FOUND = 404;
const STATUS_TIMEOUT_MS = 5_000;
const FORM_TIMEOUT_MS = 30_000;

const isProblem = (value: unknown): value is SetupProblem =>
  SETUP_PROBLEMS.some((problem) => problem === value);

const isPhase = (value: unknown): value is SetupPhase =>
  SETUP_PHASES.some((phase) => phase === value);

export async function fetchLauncherStatus(): Promise<LauncherStatus> {
  try {
    const response = await fetch(STATUS_PATH, {
      cache: 'no-store',
      signal: AbortSignal.timeout(STATUS_TIMEOUT_MS),
    });
    if (response.status === NOT_FOUND) return 'site_ready';
    if (!response.ok) return 'unreachable';
    const body = (await response.json()) as { phase?: unknown };
    return isPhase(body.phase) ? body.phase : 'unreachable';
  } catch {
    return 'unreachable';
  }
}

async function postForm(path: string, form: Partial<SetupForm>): Promise<SetupProblem | null> {
  try {
    const response = await fetch(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(form),
      signal: AbortSignal.timeout(FORM_TIMEOUT_MS),
    });
    if (response.ok) return null;
    const body = (await response.json()) as { problem?: unknown };
    return isProblem(body.problem) ? body.problem : 'setup_failed';
  } catch {
    return 'setup_failed';
  }
}

export function checkSetupCode(setupCode: string): Promise<SetupProblem | null> {
  return postForm(CHECK_PATH, { setupCode });
}

export function checkTmdbKey(setupCode: string, tmdbApiKey: string): Promise<SetupProblem | null> {
  return postForm(CHECK_PATH, { setupCode, tmdbApiKey });
}

export function submitSetup(form: SetupForm): Promise<SetupProblem | null> {
  return postForm(SUBMIT_PATH, form);
}
