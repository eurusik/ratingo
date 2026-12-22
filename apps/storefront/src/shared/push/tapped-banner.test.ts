import { isTappedBannerWaiting, rememberTappedBanner, takeTappedBanner } from './tapped-banner';

const REPLY_URL = 'https://ratingo.top/shows/andor/reviews#thread=r-1&notification=n-1';
const MINUTE = 60 * 1000;

function memoryCaches() {
  const stored = new Map<string, { json: () => Promise<unknown> }>();
  const cache = {
    put: async (key: string, response: { json: () => Promise<unknown> }) => {
      stored.set(key, response);
    },
    match: async (key: string) => stored.get(key),
    delete: async (key: string) => stored.delete(key),
  };
  return { open: async () => cache };
}

class StoredResponse {
  constructor(private readonly body: string) {}
  json = async () => JSON.parse(this.body) as unknown;
}

beforeEach(() => {
  jest.useFakeTimers();
  Object.assign(globalThis, { caches: memoryCaches(), Response: StoredResponse });
});

afterEach(() => jest.useRealTimers());

describe('the address of a tapped banner', () => {
  it('is given out once', async () => {
    await rememberTappedBanner(REPLY_URL);

    expect(await isTappedBannerWaiting()).toBe(true);
    expect(await takeTappedBanner()).toBe(REPLY_URL);
    expect(await isTappedBannerWaiting()).toBe(false);
    expect(await takeTappedBanner()).toBeNull();
  });

  it('goes to one page when two ask at the same time', async () => {
    await rememberTappedBanner(REPLY_URL);

    const taken = await Promise.all([takeTappedBanner(), takeTappedBanner()]);

    expect(taken.filter(Boolean)).toEqual([REPLY_URL]);
  });

  it('is forgotten when the page comes too late', async () => {
    await rememberTappedBanner(REPLY_URL);
    jest.advanceTimersByTime(3 * MINUTE);

    expect(await takeTappedBanner()).toBeNull();
    expect(await isTappedBannerWaiting()).toBe(false);
  });
});
