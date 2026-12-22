import {
  LAUNCH_INTRO_PLAN_KEY,
  markLaunchIntroSeen,
  planLaunchIntro,
  readLaunchIntroPosters,
  whenLaunchIntroPlanned,
} from './launch-intro-plan';

const POSTERS = ['a', 'b', 'c', 'd'].map((name) => `https://img.test/${name}.jpg`);
const browserMatchMedia = window.matchMedia;

let kept: Map<string, { blob: () => Promise<string> }>;
let unavailable: Set<string>;
let whileDownloading: () => void;

const cache = {
  add: jest.fn(async ({ url }: { url: string }) => {
    whileDownloading();
    if (unavailable.has(url)) throw new Error('unavailable');
    kept.set(url, { blob: async () => url });
  }),
  match: async (url: string) => kept.get(url),
};

function displayAsInstalledApp(isInstalled: boolean) {
  window.matchMedia = (query: string) =>
    ({ ...browserMatchMedia(query), matches: isInstalled }) as MediaQueryList;
}

function plannedPosters() {
  return JSON.parse(localStorage.getItem(LAUNCH_INTRO_PLAN_KEY) ?? 'null');
}

describe('launch intro plan', () => {
  beforeEach(() => {
    kept = new Map();
    unavailable = new Set();
    whileDownloading = () => {};
    localStorage.clear();
    cache.add.mockClear();
    displayAsInstalledApp(true);
    Object.assign(globalThis, {
      Request: class {
        constructor(readonly url: string) {}
      },
      caches: {
        open: async () => cache,
        delete: async () => {
          kept.clear();
          return true;
        },
      },
    });
  });

  afterEach(() => {
    window.matchMedia = browserMatchMedia;
    Reflect.deleteProperty(globalThis, 'caches');
    Reflect.deleteProperty(globalThis, 'Request');
  });

  it('keeps the posters for the next launch', async () => {
    await planLaunchIntro(POSTERS);

    expect(plannedPosters()).toEqual(POSTERS);
    await expect(readLaunchIntroPosters()).resolves.toEqual(POSTERS);
  });

  it('tells a waiting launch that planning has ended', async () => {
    const planned = whenLaunchIntroPlanned();

    await planLaunchIntro(POSTERS);

    await expect(planned).resolves.toBeUndefined();
  });

  it('ends the wait even when no posters could be planned', async () => {
    const planned = whenLaunchIntroPlanned();

    await planLaunchIntro([]);

    await expect(planned).resolves.toBeUndefined();
    await expect(readLaunchIntroPosters()).rejects.toThrow('No launch intro is planned');
  });

  it('does not wait for a plan without a network', async () => {
    const onLine = jest.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);

    await expect(whenLaunchIntroPlanned()).rejects.toThrow('too slow');
    onLine.mockRestore();
  });

  it('drops a plan whose poster has disappeared', async () => {
    await planLaunchIntro(POSTERS);
    kept.delete(POSTERS[0]);

    await expect(readLaunchIntroPosters()).rejects.toThrow('missing');

    expect(plannedPosters()).toBeNull();
  });

  it('downloads nothing in a browser tab', async () => {
    displayAsInstalledApp(false);

    await planLaunchIntro(POSTERS);

    expect(cache.add).not.toHaveBeenCalled();
    expect(plannedPosters()).toBeNull();
  });

  it('does not download the same posters twice', async () => {
    await planLaunchIntro(POSTERS);
    await planLaunchIntro(POSTERS);

    expect(cache.add).toHaveBeenCalledTimes(POSTERS.length);
  });

  it('plans without a poster that failed to download', async () => {
    unavailable.add(POSTERS[1]);

    await planLaunchIntro(POSTERS);

    expect(plannedPosters()).toEqual([POSTERS[0], POSTERS[2], POSTERS[3]]);
  });

  it('plans nothing when too few posters are left', async () => {
    unavailable = new Set(POSTERS.slice(0, 2));

    await planLaunchIntro(POSTERS);

    expect(plannedPosters()).toBeNull();
  });

  it('never plans again once the intro has been seen', async () => {
    markLaunchIntroSeen();

    await planLaunchIntro(POSTERS);

    expect(plannedPosters()).toBeNull();
  });

  it('drops the plan when the intro plays while posters download', async () => {
    whileDownloading = markLaunchIntroSeen;

    await planLaunchIntro(POSTERS);

    expect(plannedPosters()).toBeNull();
  });
});
