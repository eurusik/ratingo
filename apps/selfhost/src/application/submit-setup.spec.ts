import { SETUP_FORM_ERROR, TMDB_KEY_PROBLEM } from '../domain/setup-form';

import { checkSetupStep, submitSetup } from './submit-setup';

const form = { setupCode: 'CODE', tmdbApiKey: 'tmdb', siteUrl: 'http://ratingo.local:8080' };

describe('submitSetup', () => {
  it('does not call TMDB when the code is wrong', async () => {
    const findTmdbKeyProblem = jest.fn();

    const result = await submitSetup(form, { codeMatches: () => false, findTmdbKeyProblem });

    expect(result).toEqual({ ok: false, problem: SETUP_FORM_ERROR.WRONG_CODE });
    expect(findTmdbKeyProblem).not.toHaveBeenCalled();
  });

  it('reports what TMDB said about the key', async () => {
    const result = await submitSetup(form, {
      codeMatches: () => true,
      findTmdbKeyProblem: () => Promise.resolve(TMDB_KEY_PROBLEM.REJECTED),
    });

    expect(result).toEqual({ ok: false, problem: TMDB_KEY_PROBLEM.REJECTED });
  });

  it('returns the keys and the address once TMDB accepts the key', async () => {
    const result = await submitSetup(form, {
      codeMatches: () => true,
      findTmdbKeyProblem: () => Promise.resolve(null),
    });

    expect(result).toEqual({
      ok: true,
      request: {
        keys: { tmdbApiKey: 'tmdb', traktClientId: undefined, omdbApiKey: undefined },
        siteUrl: 'http://ratingo.local:8080',
      },
    });
  });
});

describe('checkSetupStep', () => {
  const accepting = { codeMatches: () => true, findTmdbKeyProblem: () => Promise.resolve(null) };

  it('checks only the code when no key was sent', async () => {
    const findTmdbKeyProblem = jest.fn();

    expect(
      await checkSetupStep({ setupCode: 'CODE' }, { ...accepting, findTmdbKeyProblem }),
    ).toBeNull();
    expect(findTmdbKeyProblem).not.toHaveBeenCalled();
  });

  it('names a wrong code before anything else', async () => {
    expect(
      await checkSetupStep(
        { setupCode: 'x', tmdbApiKey: 'tmdb' },
        { ...accepting, codeMatches: () => false },
      ),
    ).toBe(SETUP_FORM_ERROR.WRONG_CODE);
  });

  it('asks for the key when it is blank and passes on what TMDB says about it', async () => {
    expect(await checkSetupStep({ setupCode: 'CODE', tmdbApiKey: ' ' }, accepting)).toBe(
      SETUP_FORM_ERROR.TMDB_KEY_MISSING,
    );
    expect(
      await checkSetupStep(
        { setupCode: 'CODE', tmdbApiKey: 'tmdb' },
        { ...accepting, findTmdbKeyProblem: () => Promise.resolve(TMDB_KEY_PROBLEM.UNREACHABLE) },
      ),
    ).toBe(TMDB_KEY_PROBLEM.UNREACHABLE);
  });
});
