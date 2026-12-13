const ORIGINAL_ENV = process.env;

interface DeploymentEnv {
  APP_ENV?: string;
  NEXT_PUBLIC_GA_MEASUREMENT_ID?: string;
  NEXT_PUBLIC_CLARITY_PROJECT_ID?: string;
  NEXT_PUBLIC_API_URL?: string;
  API_INTERNAL_URL?: string;
  INTERNAL_API_SECRET?: string;
}

function loadEnv(deployment: DeploymentEnv): typeof import('./env') {
  process.env = { ...ORIGINAL_ENV, ...deployment };
  let env: typeof import('./env') | undefined;
  jest.isolateModules(() => {
    env = jest.requireActual<typeof import('./env')>('./env');
  });
  return env as typeof import('./env');
}

describe('site environment gating', () => {
  afterEach(() => {
    process.env = ORIGINAL_ENV;
  });

  it('treats only the production deployment as the production site', () => {
    const env = loadEnv({ APP_ENV: 'production' });

    expect(env.IS_PRODUCTION_SITE).toBe(true);
  });

  it.each([undefined, '', '   '])(
    'sends no analytics from a production build when the ids are %p',
    (id) => {
      const env = loadEnv({
        APP_ENV: 'production',
        NEXT_PUBLIC_GA_MEASUREMENT_ID: id,
        NEXT_PUBLIC_CLARITY_PROJECT_ID: id,
      });

      expect(env.GA_MEASUREMENT_ID).toBeNull();
      expect(env.CLARITY_PROJECT_ID).toBeNull();
    },
  );

  it.each<[string, DeploymentEnv]>([
    ['the dev deployment', { APP_ENV: 'dev' }],
    ['a CI build', { APP_ENV: 'ci' }],
    ['a local build', {}],
  ])('keeps %s out of search, Google Analytics and Clarity', (_name, deployment) => {
    const env = loadEnv({
      ...deployment,
      NEXT_PUBLIC_GA_MEASUREMENT_ID: 'G-OVERRIDE',
      NEXT_PUBLIC_CLARITY_PROJECT_ID: 'override',
    });

    expect(env.IS_PRODUCTION_SITE).toBe(false);
    expect(env.GA_MEASUREMENT_ID).toBeNull();
    expect(env.CLARITY_PROJECT_ID).toBeNull();
  });

  it('uses the analytics ids the production build is given', () => {
    const env = loadEnv({
      APP_ENV: 'production',
      NEXT_PUBLIC_GA_MEASUREMENT_ID: ' G-CONFIGURED ',
      NEXT_PUBLIC_CLARITY_PROJECT_ID: 'configured',
    });

    expect(env.GA_MEASUREMENT_ID).toBe('G-CONFIGURED');
    expect(env.CLARITY_PROJECT_ID).toBe('configured');
  });
});

describe('API origins', () => {
  afterEach(() => {
    process.env = ORIGINAL_ENV;
  });

  it('sends server requests over the private network when API_INTERNAL_URL is set', () => {
    const env = loadEnv({
      NEXT_PUBLIC_API_URL: 'https://api-dev.ratingo.top',
      API_INTERNAL_URL: 'http://ratingo.railway.internal:8080/',
    });

    expect(env.API_BASE_URL).toBe('https://api-dev.ratingo.top/api');
    expect(env.SERVER_API_BASE_URL).toBe('http://ratingo.railway.internal:8080/api');
  });

  it.each([undefined, ''])(
    'falls back to the public API when API_INTERNAL_URL is %p',
    (internal) => {
      const env = loadEnv({
        NEXT_PUBLIC_API_URL: 'https://api-dev.ratingo.top',
        API_INTERNAL_URL: internal,
      });

      expect(env.SERVER_API_BASE_URL).toBe('https://api-dev.ratingo.top/api');
    },
  );
});

describe('server API headers', () => {
  afterEach(() => {
    process.env = ORIGINAL_ENV;
  });

  it('marks server requests as internal when INTERNAL_API_SECRET is set', () => {
    const env = loadEnv({ INTERNAL_API_SECRET: ' internal-secret ' });

    expect(env.SERVER_API_HEADERS).toEqual({ 'x-ratingo-internal': 'internal-secret' });
  });

  it.each([undefined, '', '   '])('sends no internal header when the secret is %p', (secret) => {
    const env = loadEnv({ INTERNAL_API_SECRET: secret });

    expect(env.SERVER_API_HEADERS).toEqual({});
  });
});
