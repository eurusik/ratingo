import webRevalidationConfig, {
  resolveRevalidateUrl,
  resolveRevalidationDisabledReason,
  WEB_REVALIDATE_PATH,
} from './web-revalidation.config';

const ORIGINAL_ENV = process.env;
const ORIGIN = 'https://ratingo.top';
const URL = `${ORIGIN}${WEB_REVALIDATE_PATH}`;
const SECRET = 's'.repeat(40);

describe('web-revalidation.config / disabled reason', () => {
  afterEach(() => {
    process.env = ORIGINAL_ENV;
  });

  it('is silent when revalidation is fully configured or fully off', () => {
    expect(resolveRevalidationDisabledReason(ORIGIN, URL, SECRET)).toBeNull();
    expect(resolveRevalidationDisabledReason(undefined, null, null)).toBeNull();
  });

  it.each<[string, string | undefined, string | null, string | null, RegExp]>([
    ['a rejected origin', 'http://ratingo.top', null, SECRET, /not an allowed https origin/],
    ['an origin without a secret', ORIGIN, URL, null, /WEB_REVALIDATE_SECRET is not/],
    ['a secret without an origin', undefined, null, SECRET, /WEB_REVALIDATE_ORIGIN is not/],
  ])('names the reason for %s', (_case, origin, url, secret, reason) => {
    expect(resolveRevalidationDisabledReason(origin, url, secret)).toMatch(reason);
  });

  it('treats a whitespace-only secret as missing', () => {
    process.env = {
      ...ORIGINAL_ENV,
      WEB_REVALIDATE_ORIGIN: ORIGIN,
      WEB_REVALIDATE_SECRET: '   ',
    };
    const config = webRevalidationConfig();
    expect(config.secret).toBeNull();
    expect(config.disabledReason).toMatch(/WEB_REVALIDATE_SECRET is not/);
  });
});

describe('web-revalidation.config / resolveRevalidateUrl', () => {
  it('returns null when the origin is not set', () => {
    expect(resolveRevalidateUrl(undefined)).toBeNull();
    expect(resolveRevalidateUrl('')).toBeNull();
  });

  it('builds the revalidate URL for allow-listed https hosts', () => {
    expect(resolveRevalidateUrl('https://ratingo.top')).toBe(
      `https://ratingo.top${WEB_REVALIDATE_PATH}`,
    );
    expect(resolveRevalidateUrl('https://dev.ratingo.top/')).toBe(
      `https://dev.ratingo.top${WEB_REVALIDATE_PATH}`,
    );
  });

  it('ignores any path in the configured origin', () => {
    expect(resolveRevalidateUrl('https://ratingo.top/some/other/path')).toBe(
      `https://ratingo.top${WEB_REVALIDATE_PATH}`,
    );
  });

  it('rejects plain http so the secret is never sent unencrypted', () => {
    expect(resolveRevalidateUrl('http://ratingo.top')).toBeNull();
  });

  it.each(['http://127.0.0.1:3000', 'http://localhost:3003'])(
    'accepts %s, where the site runs next to the API',
    (origin) => {
      expect(resolveRevalidateUrl(origin)).toBe(`${origin}${WEB_REVALIDATE_PATH}`);
    },
  );

  it('accepts plain http inside the private network of Railway', () => {
    expect(resolveRevalidateUrl('http://storefront.railway.internal:3000')).toBe(
      `http://storefront.railway.internal:3000${WEB_REVALIDATE_PATH}`,
    );
    expect(resolveRevalidateUrl('http://railway.internal.evil.example.com')).toBeNull();
    expect(resolveRevalidateUrl('http://evil-railway.internal')).toBeNull();
  });

  it('rejects hosts that only look like this machine', () => {
    expect(resolveRevalidateUrl('http://localhost.evil.example.com')).toBeNull();
    expect(resolveRevalidateUrl('http://127.0.0.1.evil.example.com')).toBeNull();
    expect(resolveRevalidateUrl('http://127.0.0.1@evil.example.com')).toBeNull();
  });

  it('rejects hosts outside the allow-list', () => {
    expect(resolveRevalidateUrl('https://evil.example.com')).toBeNull();
    expect(resolveRevalidateUrl('https://ratingo.top.evil.example.com')).toBeNull();
    expect(resolveRevalidateUrl('https://169.254.169.254')).toBeNull();
  });

  it('rejects values that are not URLs', () => {
    expect(resolveRevalidateUrl('ratingo.top')).toBeNull();
  });
});
