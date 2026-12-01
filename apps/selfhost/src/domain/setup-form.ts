import { normalizeSiteUrl, type ProviderKeys, readProviderKeys } from './settings';

export const SETUP_FORM_FIELDS = [
  'setupCode',
  'tmdbApiKey',
  'siteUrl',
  'traktClientId',
  'omdbApiKey',
  'mdblistApiKey',
] as const;

export type SetupFormField = (typeof SETUP_FORM_FIELDS)[number];

export type SetupForm = Partial<Record<SetupFormField, string>>;

export const SETUP_FORM_ERROR = {
  WRONG_CODE: 'wrong_code',
  TMDB_KEY_MISSING: 'tmdb_key_missing',
  SITE_URL_INVALID: 'site_url_invalid',
} as const;

export type SetupFormError = (typeof SETUP_FORM_ERROR)[keyof typeof SETUP_FORM_ERROR];

export const TMDB_KEY_PROBLEM = {
  REJECTED: 'tmdb_key_rejected',
  UNREACHABLE: 'tmdb_unreachable',
} as const;

export type TmdbKeyProblem = (typeof TMDB_KEY_PROBLEM)[keyof typeof TMDB_KEY_PROBLEM];

export const SETUP_REFUSAL = {
  TOO_MANY_ATTEMPTS: 'too_many_attempts',
  BUSY: 'setup_busy',
  FAILED: 'setup_failed',
} as const;

export type SetupRefusal = (typeof SETUP_REFUSAL)[keyof typeof SETUP_REFUSAL];

export type SetupProblem = SetupFormError | TmdbKeyProblem | SetupRefusal;

export const SETUP_PROBLEMS: readonly SetupProblem[] = [
  ...Object.values(SETUP_FORM_ERROR),
  ...Object.values(TMDB_KEY_PROBLEM),
  ...Object.values(SETUP_REFUSAL),
];

type CodeAndKey = { ok: true; keys: ProviderKeys | null } | { ok: false; error: SetupFormError };

export type ValidatedSetupForm =
  { ok: true; keys: ProviderKeys; siteUrl: string } | { ok: false; error: SetupFormError };

export const validateSetupCodeAndKey = (
  form: SetupForm,
  codeMatches: (given: string) => boolean,
): CodeAndKey => {
  if (!codeMatches(form.setupCode ?? '')) {
    return { ok: false, error: SETUP_FORM_ERROR.WRONG_CODE };
  }
  if (form.tmdbApiKey === undefined) return { ok: true, keys: null };
  const keys = readProviderKeys(form);
  if (!keys) return { ok: false, error: SETUP_FORM_ERROR.TMDB_KEY_MISSING };
  return { ok: true, keys };
};

export const validateSetupForm = (
  form: SetupForm,
  codeMatches: (given: string) => boolean,
): ValidatedSetupForm => {
  const checked = validateSetupCodeAndKey(
    { ...form, tmdbApiKey: form.tmdbApiKey ?? '' },
    codeMatches,
  );
  if (!checked.ok) return checked;
  if (!checked.keys) return { ok: false, error: SETUP_FORM_ERROR.TMDB_KEY_MISSING };
  const siteUrl = normalizeSiteUrl(form.siteUrl ?? '');
  if (!siteUrl) return { ok: false, error: SETUP_FORM_ERROR.SITE_URL_INVALID };
  return { ok: true, keys: checked.keys, siteUrl };
};
