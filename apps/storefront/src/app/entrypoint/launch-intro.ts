import {
  LAUNCH_INTRO_ATTRIBUTE,
  forgetLaunchIntro,
  markLaunchIntroSeen,
  readLaunchIntroPosters,
} from '@/shared/lib';
import { settleNudge } from './launch-handoff';

const LONGEST_PREPARATION_MS = 1500;
const LONGEST_SETTLE_MS = 700;
const TILE_SELECTOR = '[data-launch-tile] [data-brand-icon]';

export function isLaunchIntroExpected(): boolean {
  return document.documentElement.hasAttribute(LAUNCH_INTRO_ATTRIBUTE);
}

function withinTime<T>(work: Promise<T>, limitMs: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const limit = setTimeout(
      () => reject(new Error(`Launch intro was not ready in ${limitMs} ms`)),
      limitMs,
    );
    work.then(resolve, reject).finally(() => clearTimeout(limit));
  });
}

async function prepareIntro() {
  const [film, posters] = await Promise.all([
    import('./launch-intro-film'),
    readLaunchIntroPosters(),
  ]);
  return { playIntroFilm: film.playIntroFilm, posters };
}

async function settleTile(tile: HTMLElement) {
  settleNudge(tile);
  await Promise.all(tile.getAnimations({ subtree: true }).map((animation) => animation.finished));
}

export async function playLaunchIntro(screen: HTMLElement, signal: AbortSignal): Promise<void> {
  try {
    const { playIntroFilm, posters } = await withinTime(prepareIntro(), LONGEST_PREPARATION_MS);
    if (signal.aborted) return;
    const tile = screen.querySelector<HTMLElement>(TILE_SELECTOR);
    if (!tile) throw new Error('The launch screen has no logo tile');
    await withinTime(settleTile(tile), LONGEST_SETTLE_MS);
    if (signal.aborted) return;
    markLaunchIntroSeen();
    await playIntroFilm(screen, tile, posters, signal);
  } catch (error) {
    console.warn('Could not play the launch intro', { error });
    forgetLaunchIntro();
  } finally {
    if (!signal.aborted) document.documentElement.removeAttribute(LAUNCH_INTRO_ATTRIBUTE);
  }
}
