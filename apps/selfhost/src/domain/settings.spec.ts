import * as fc from 'fast-check';

import {
  generateSecrets,
  normalizeSiteUrl,
  readProviderKeys,
  SECRET_BYTES,
  SECRET_NAMES,
} from './settings';

const plainWebUrl = fc
  .webUrl({ withQueryParameters: false, withFragments: false })
  .filter((input) => !/['"`<>\\\s]/.test(input) && !new URL(input).username);

describe('normalizeSiteUrl', () => {
  it('keeps the origin and path, without trailing slashes', () => {
    fc.assert(
      fc.property(plainWebUrl, (input) => {
        const url = new URL(input);
        const normalized = normalizeSiteUrl(`${input}///`);

        expect(normalized).toBe(`${url.origin}${url.pathname}`.replace(/\/+$/, ''));
      }),
    );
  });

  it('is idempotent', () => {
    fc.assert(
      fc.property(plainWebUrl, (input) => {
        const once = normalizeSiteUrl(input);
        expect(once).not.toBeNull();
        expect(normalizeSiteUrl(once ?? '')).toBe(once);
      }),
    );
  });

  it('never returns characters that could break out of the page source', () => {
    fc.assert(
      fc.property(fc.string(), (input) => {
        expect(normalizeSiteUrl(input) ?? '').not.toMatch(/['"`<>\\\s]/);
      }),
    );
  });

  it.each([
    ['', 'empty'],
    ['192.168.1.10:8080', 'no scheme'],
    ['ftp://example.com', 'not http'],
    ['https://user:pass@example.com', 'credentials'],
    ['https://example.com/?a=1', 'query'],
    ['https://example.com/#top', 'fragment'],
    ["https://example.com/a'b", 'quote'],
  ])('rejects %s (%s)', (input) => {
    expect(normalizeSiteUrl(input)).toBeNull();
  });

  it('normalizes a home network address', () => {
    expect(normalizeSiteUrl(' http://192.168.1.10:8080/ ')).toBe('http://192.168.1.10:8080');
  });
});

describe('generateSecrets', () => {
  it('fills every secret from the random source with the full length', () => {
    let counter = 0;
    const secrets = generateSecrets((bytes) => `${counter++}`.padStart(bytes * 2, '0'));

    expect(Object.keys(secrets).sort()).toEqual([...SECRET_NAMES].sort());
    expect(new Set(Object.values(secrets)).size).toBe(SECRET_NAMES.length);
    for (const value of Object.values(secrets)) expect(value).toHaveLength(SECRET_BYTES * 2);
  });
});

describe('readProviderKeys', () => {
  const blank = fc.constantFrom('', ' ', '\t', '  \n');
  const key = fc.stringMatching(/^[A-Za-z0-9]{1,40}$/);

  it('needs a TMDB key', () => {
    fc.assert(
      fc.property(blank, (tmdbApiKey) => {
        expect(readProviderKeys({ tmdbApiKey })).toBeNull();
      }),
    );
  });

  it('trims keys and treats blank optional keys as missing', () => {
    fc.assert(
      fc.property(key, key, blank, (tmdbApiKey, omdbApiKey, traktClientId) => {
        expect(
          readProviderKeys({ tmdbApiKey: ` ${tmdbApiKey} `, omdbApiKey, traktClientId }),
        ).toEqual({ tmdbApiKey, omdbApiKey, traktClientId: undefined });
      }),
    );
  });
});
