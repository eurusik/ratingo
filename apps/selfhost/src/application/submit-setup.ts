import {
  type SetupForm,
  type SetupProblem,
  validateSetupCodeAndKey,
  validateSetupForm,
} from '../domain/setup-form';

import { type FindTmdbKeyProblem, type SetupRequest } from './ports';

export type SetupSubmission =
  { ok: true; request: SetupRequest } | { ok: false; problem: SetupProblem };

export interface SubmitSetupDeps {
  codeMatches: (given: string) => boolean;
  findTmdbKeyProblem: FindTmdbKeyProblem;
}

export const submitSetup = async (
  form: SetupForm,
  { codeMatches, findTmdbKeyProblem }: SubmitSetupDeps,
): Promise<SetupSubmission> => {
  const validated = validateSetupForm(form, codeMatches);
  if (!validated.ok) return { ok: false, problem: validated.error };
  const tmdbProblem = await findTmdbKeyProblem(validated.keys.tmdbApiKey);
  if (tmdbProblem) return { ok: false, problem: tmdbProblem };
  return { ok: true, request: { keys: validated.keys, siteUrl: validated.siteUrl } };
};

export const checkSetupStep = async (
  form: SetupForm,
  { codeMatches, findTmdbKeyProblem }: SubmitSetupDeps,
): Promise<SetupProblem | null> => {
  const checked = validateSetupCodeAndKey(form, codeMatches);
  if (!checked.ok) return checked.error;
  return checked.keys ? findTmdbKeyProblem(checked.keys.tmdbApiKey) : null;
};
