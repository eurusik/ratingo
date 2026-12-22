import { isOnLightConnection } from '../scheduling/when-idle';

export const LAUNCH_INTRO_PLAN_KEY = 'ratingo:launch-intro';
export const LAUNCH_INTRO_ATTRIBUTE = 'data-launch-intro';
export const LAUNCH_INTRO_MAX_POSTERS = 6;

const INTRO_EDITION = '1';
const SEEN_KEY = 'ratingo:launch-intro-seen';
const POSTER_CACHE = 'launch-intro';
const MIN_POSTERS = 3;
const STANDALONE_DISPLAY = '(display-mode: standalone)';

function isIntroWanted(): boolean {
  return (
    window.matchMedia(STANDALONE_DISPLAY).matches &&
    'caches' in window &&
    !isOnLightConnection() &&
    localStorage.getItem(SEEN_KEY) !== INTRO_EDITION
  );
}

async function keepPosters(posterUrls: readonly string[]): Promise<string[]> {
  await caches.delete(POSTER_CACHE);
  const cache = await caches.open(POSTER_CACHE);
  const downloads = await Promise.allSettled(
    posterUrls.map((url) => cache.add(new Request(url, { mode: 'cors', credentials: 'omit' }))),
  );
  return posterUrls.filter((_, index) => downloads[index].status === 'fulfilled');
}

export async function planLaunchIntro(posterUrls: readonly string[]): Promise<void> {
  try {
    if (!isIntroWanted() || posterUrls.length < MIN_POSTERS) return;
    if (localStorage.getItem(LAUNCH_INTRO_PLAN_KEY) === JSON.stringify(posterUrls)) return;
    localStorage.removeItem(LAUNCH_INTRO_PLAN_KEY);
    const keptPosters = await keepPosters(posterUrls);
    if (!isIntroWanted() || keptPosters.length < MIN_POSTERS) return forgetLaunchIntro();
    localStorage.setItem(LAUNCH_INTRO_PLAN_KEY, JSON.stringify(keptPosters));
  } catch (error) {
    console.warn('Could not prepare the launch intro', { error });
  }
}

export async function readLaunchIntroPosters(): Promise<Blob[]> {
  const plan = localStorage.getItem(LAUNCH_INTRO_PLAN_KEY);
  if (!plan) throw new Error('No launch intro is planned');
  const cache = await caches.open(POSTER_CACHE);
  return Promise.all(
    (JSON.parse(plan) as string[]).map(async (url) => {
      const response = await cache.match(url);
      if (!response) throw new Error(`Launch intro poster is missing: ${url}`);
      return response.blob();
    }),
  );
}

export function forgetLaunchIntro(): void {
  try {
    localStorage.removeItem(LAUNCH_INTRO_PLAN_KEY);
    if ('caches' in window) void caches.delete(POSTER_CACHE);
  } catch (error) {
    console.warn('Could not forget the launch intro', { error });
  }
}

export function markLaunchIntroSeen(): void {
  localStorage.setItem(SEEN_KEY, INTRO_EDITION);
  forgetLaunchIntro();
}
