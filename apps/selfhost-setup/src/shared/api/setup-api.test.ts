import { fetchLauncherStatus, submitSetup, type SetupForm } from './setup-api';

const form: SetupForm = {
  setupCode: 'ABCD2345',
  tmdbApiKey: 'tmdb',
  siteUrl: 'http://ratingo.local:8080',
  traktClientId: '',
  omdbApiKey: '',
  mdblistApiKey: '',
};

const answer = (status: number, body?: unknown) =>
  jest.fn(() =>
    Promise.resolve(new Response(body === undefined ? null : JSON.stringify(body), { status })),
  );

describe('setup API', () => {
  const realFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  it.each([
    [answer(200, { phase: 'setup' }), 'setup'],
    [answer(200, { phase: 'starting' }), 'starting'],
    [answer(404), 'site_ready'],
    [answer(503), 'unreachable'],
    [answer(200, { phase: 'something else' }), 'unreachable'],
    [jest.fn(() => Promise.reject(new TypeError('connection refused'))), 'unreachable'],
  ])('reads the launcher status', async (fetchImpl, status) => {
    globalThis.fetch = fetchImpl as unknown as typeof fetch;

    expect(await fetchLauncherStatus()).toBe(status);
  });

  it('sends the form as JSON and reports no problem when it is accepted', async () => {
    const fetchImpl = answer(200, { ok: true });
    globalThis.fetch = fetchImpl as unknown as typeof fetch;

    expect(await submitSetup(form)).toBeNull();
    expect(fetchImpl).toHaveBeenCalledWith(
      '/setup',
      expect.objectContaining({ method: 'POST', body: JSON.stringify(form) }),
    );
  });

  it.each([
    [answer(400, { ok: false, problem: 'wrong_code' }), 'wrong_code'],
    [answer(429, { ok: false, problem: 'too_many_attempts' }), 'too_many_attempts'],
    [answer(500, { ok: false, problem: 'never heard of it' }), 'setup_failed'],
    [answer(502), 'setup_failed'],
    [jest.fn(() => Promise.reject(new TypeError('offline'))), 'setup_failed'],
  ])('reports the problem the launcher names, or a general one', async (fetchImpl, problem) => {
    globalThis.fetch = fetchImpl as unknown as typeof fetch;

    expect(await submitSetup(form)).toBe(problem);
  });
});
