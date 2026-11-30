import { gzipSync } from 'node:zlib';

import { type SetupRequest } from '../application/ports';
import { TMDB_KEY_PROBLEM } from '../domain/setup-form';

import {
  ASSETS_PREFIX,
  CHECK_ROUTE,
  LauncherPage,
  SETUP_ROUTE,
  STATUS_ROUTE,
} from './launcher-page';
import { type StaticAssets } from './static-assets';
import { silentLogger } from '../test-support/testing';

const ANY_FREE_PORT = 0;
const CODE = 'ABCD2345';

const asset = (text: string, contentType: string) => ({
  body: Buffer.from(text),
  gzipped: gzipSync(Buffer.from(text)),
  contentType,
});

const assets: StaticAssets = {
  index: asset('<html>setup</html>', 'text/html; charset=utf-8'),
  byName: new Map([['app.js', asset('console.log(1)', 'text/javascript')]]),
};

const validForm = { setupCode: CODE, tmdbApiKey: 'tmdb', siteUrl: 'http://ratingo.local:8080' };

describe('LauncherPage', () => {
  let page: LauncherPage;
  let origin: string;

  const post = (body: unknown) =>
    fetch(`${origin}${SETUP_ROUTE}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    });

  const askForSetup = (
    tmdbProblem: (typeof TMDB_KEY_PROBLEM)[keyof typeof TMDB_KEY_PROBLEM] | null,
  ) =>
    page.requestSetup({
      codeMatches: (given) => given === CODE,
      findTmdbKeyProblem: () => Promise.resolve(tmdbProblem),
    });

  beforeEach(async () => {
    page = new LauncherPage(assets, silentLogger());
    origin = `http://127.0.0.1:${await page.listen(ANY_FREE_PORT)}`;
  });

  afterEach(() => page.close());

  it('says it is starting until someone asks for setup', async () => {
    expect(await (await fetch(`${origin}${STATUS_ROUTE}`)).json()).toEqual({ phase: 'starting' });

    void askForSetup(null);

    expect(await (await fetch(`${origin}${STATUS_ROUTE}`)).json()).toEqual({ phase: 'setup' });
  });

  it('serves the page for any address, its assets by name, and refuses API calls', async () => {
    const home = await fetch(`${origin}/shows/anything`);
    expect(await home.text()).toBe('<html>setup</html>');
    expect(home.headers.get('cache-control')).toBe('no-store');
    expect(home.headers.get('content-security-policy')).toContain("script-src 'self'");

    expect(await (await fetch(`${origin}${ASSETS_PREFIX}app.js`)).text()).toBe('console.log(1)');
    expect((await fetch(`${origin}${ASSETS_PREFIX}..%2Flauncher-page.ts`)).status).toBe(404);
    expect((await fetch(`${origin}/api/health`)).status).toBe(503);
    expect((await fetch(`${origin}/sw.js`)).status).toBe(404);
  });

  it('resolves with the keys once the code and the TMDB key are accepted', async () => {
    const setup = askForSetup(null);

    const response = await post(validForm);

    expect(response.status).toBe(200);
    expect(await setup).toEqual<SetupRequest>({
      keys: { tmdbApiKey: 'tmdb', traktClientId: undefined, omdbApiKey: undefined },
      siteUrl: 'http://ratingo.local:8080',
    });
    expect(page.phase).toBe('starting');
  });

  it.each([
    ['a wrong code', { ...validForm, setupCode: 'NOPE' }, null, 'wrong_code'],
    ['a key TMDB rejects', validForm, TMDB_KEY_PROBLEM.REJECTED, 'tmdb_key_rejected'],
    ['a body that is not JSON', 'not json', null, 'setup_failed'],
  ] as const)('answers 400 with the problem for %s', async (_case, body, tmdbProblem, problem) => {
    void askForSetup(tmdbProblem);

    const response = await post(body);

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ ok: false, problem });
    expect(page.phase).toBe('setup');
  });

  it('checks the code and the key one step at a time without finishing the setup', async () => {
    void askForSetup(TMDB_KEY_PROBLEM.REJECTED);
    const check = (body: object) =>
      fetch(`${origin}${CHECK_ROUTE}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });

    expect((await check({ setupCode: CODE })).status).toBe(200);
    expect(await (await check({ setupCode: 'NOPE' })).json()).toEqual({
      ok: false,
      problem: 'wrong_code',
    });
    expect(await (await check({ setupCode: CODE, tmdbApiKey: 'bad' })).json()).toEqual({
      ok: false,
      problem: 'tmdb_key_rejected',
    });
    expect(page.phase).toBe('setup');
  });

  it('refuses a form that is too large', async () => {
    void askForSetup(null);

    const response = await post({ ...validForm, tmdbApiKey: 'x'.repeat(32 * 1024) }).catch(
      () => null,
    );

    expect(response?.status ?? 413).toBe(413);
    expect(page.phase).toBe('setup');
  });

  it('refuses a second setup after the first one was accepted', async () => {
    const setup = askForSetup(null);
    await post(validForm);
    await setup;

    expect((await post(validForm)).status).toBe(409);
  });

  it('answers a second tab with setup_busy while a key is being checked', async () => {
    let finishCheck: (problem: null) => void = () => undefined;
    void page.requestSetup({
      codeMatches: (given) => given === CODE,
      findTmdbKeyProblem: () => new Promise((resolve) => (finishCheck = resolve)),
    });

    const first = post(validForm);
    await new Promise((resolve) => setTimeout(resolve, 50));
    const second = await post(validForm);
    finishCheck(null);

    expect(second.status).toBe(409);
    expect(await second.json()).toEqual({ ok: false, problem: 'setup_busy' });
    expect((await first).status).toBe(200);
  });

  it('sends assets gzipped to browsers that accept it', async () => {
    const response = await fetch(`${origin}${ASSETS_PREFIX}app.js`, {
      headers: { 'accept-encoding': 'gzip' },
    });

    expect(response.headers.get('content-encoding')).toBe('gzip');
    expect(await response.text()).toBe('console.log(1)');
  });

  it('stops accepting codes after too many wrong ones', async () => {
    void askForSetup(null);
    let last = 400;
    for (let attempt = 0; attempt < 31; attempt += 1) {
      last = (await post({ ...validForm, setupCode: 'NOPE' })).status;
    }

    expect(last).toBe(429);
    expect((await post(validForm)).status).toBe(429);
  });
});
