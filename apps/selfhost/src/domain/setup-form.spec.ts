import * as fc from 'fast-check';

import { SETUP_FORM_ERROR, validateSetupForm } from './setup-form';

const validForm = {
  setupCode: 'ABCD2345',
  tmdbApiKey: 'tmdb-key',
  siteUrl: 'http://192.168.1.10:8080/',
};

describe('validateSetupForm', () => {
  it('returns the trimmed keys and the normalized address', () => {
    expect(validateSetupForm(validForm, (given) => given === 'ABCD2345')).toEqual({
      ok: true,
      keys: { tmdbApiKey: 'tmdb-key', traktClientId: undefined, omdbApiKey: undefined },
      siteUrl: 'http://192.168.1.10:8080',
    });
  });

  it('rejects a wrong code before looking at anything else', () => {
    fc.assert(
      fc.property(fc.string(), fc.string(), (tmdbApiKey, siteUrl) => {
        expect(validateSetupForm({ setupCode: 'x', tmdbApiKey, siteUrl }, () => false)).toEqual({
          ok: false,
          error: SETUP_FORM_ERROR.WRONG_CODE,
        });
      }),
    );
  });

  it('asks for the TMDB key before the address', () => {
    expect(
      validateSetupForm({ ...validForm, tmdbApiKey: ' ', siteUrl: 'nonsense' }, () => true),
    ).toEqual({ ok: false, error: SETUP_FORM_ERROR.TMDB_KEY_MISSING });
  });

  it('rejects an address that is not http(s)', () => {
    expect(validateSetupForm({ ...validForm, siteUrl: 'ratingo.local' }, () => true)).toEqual({
      ok: false,
      error: SETUP_FORM_ERROR.SITE_URL_INVALID,
    });
  });
});
