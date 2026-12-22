import { isOnLightConnection } from '../scheduling/when-idle';

export const LAUNCH_INTRO_PLAN_KEY = 'ratingo:launch-intro';
export const LAUNCH_INTRO_ATTRIBUTE = 'data-launch-intro';
export const LAUNCH_INTRO_MAX_POSTERS = 6;

export const LAUNCH_INTRO_EDITION = '1';
export const LAUNCH_INTRO_SEEN_KEY = 'ratingo:launch-intro-seen';

const PLANNING_ENDED_EVENT = 'ratingo:launch-intro-planning-ended';
const POSTER_CACHE = 'launch-intro';
const MIN_POSTERS = 3;
const STANDALONE_DISPLAY = '(display-mode: standalone)';

function isIntroWanted(): boolean {
  return (
    window.matchMedia(STANDALONE_DISPLAY).matches &&
    'caches' in window &&
    !isOnLightConnection() &&
    localStorage.getItem(LAUNCH_INTRO_SEEN_KEY) !== LAUNCH_INTRO_EDITION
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
  } finally {
    document.dispatchEvent(new Event(PLANNING_ENDED_EVENT));
  }
}

export function isLaunchIntroExpected(): boolean {
  return document.documentElement.hasAttribute(LAUNCH_INTRO_ATTRIBUTE);
}

export function isLaunchIntroPlanned(): boolean {
  return localStorage.getItem(LAUNCH_INTRO_PLAN_KEY) !== null;
}

export async function whenLaunchIntroPlanned(): Promise<void> {
  if (isLaunchIntroPlanned()) return;
  if (!navigator.onLine || isOnLightConnection()) {
    throw new Error('The connection is too slow to plan a launch intro');
  }
  await new Promise<void>((resolve) => {
    document.addEventListener(PLANNING_ENDED_EVENT, () => resolve(), { once: true });
  });
}

export async function readLaunchIntroPosters(): Promise<Blob[]> {
  const plan = localStorage.getItem(LAUNCH_INTRO_PLAN_KEY);
  if (!plan) throw new Error('No launch intro is planned');
  const cache = await caches.open(POSTER_CACHE);
  return Promise.all(
    (JSON.parse(plan) as string[]).map(async (url) => {
      const response = await cache.match(url);
      if (!response) {
        forgetLaunchIntro();
        throw new Error(`Launch intro poster is missing: ${url}`);
      }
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
  localStorage.setItem(LAUNCH_INTRO_SEEN_KEY, LAUNCH_INTRO_EDITION);
  forgetLaunchIntro();
}
