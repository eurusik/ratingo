const TAPPED_BANNER_CACHE = 'tapped-banner';
const TAPPED_BANNER_KEY = '/tapped-banner';
const FRESH_FOR_MS = 2 * 60 * 1000;

export const TAPPED_BANNER_MESSAGE = 'tapped-banner';

interface TappedBanner {
  url: string;
  tappedAt: number;
}

export async function rememberTappedBanner(url: string): Promise<void> {
  const cache = await caches.open(TAPPED_BANNER_CACHE);
  const tapped: TappedBanner = { url, tappedAt: Date.now() };
  await cache.put(TAPPED_BANNER_KEY, new Response(JSON.stringify(tapped)));
}

export async function isTappedBannerWaiting(): Promise<boolean> {
  const cache = await caches.open(TAPPED_BANNER_CACHE);
  return (await cache.match(TAPPED_BANNER_KEY)) !== undefined;
}

export async function takeTappedBanner(): Promise<string | null> {
  const cache = await caches.open(TAPPED_BANNER_CACHE);
  const stored = await cache.match(TAPPED_BANNER_KEY);
  if (!stored) return null;
  const isMine = await cache.delete(TAPPED_BANNER_KEY);
  const { url, tappedAt } = (await stored.json()) as TappedBanner;
  return isMine && Date.now() - tappedAt < FRESH_FOR_MS ? url : null;
}
