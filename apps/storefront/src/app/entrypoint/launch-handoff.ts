import { LAUNCH_MARK_SIZE, LAUNCH_TARGET_SELECTOR } from '@/shared/lib';
import { PUSH_EASE, REVEAL_DELAY_MS, REVEAL_MS } from './launch-screen-style';

const FLIGHT_MS = 420;
const BACKDROP_MS = 340;
const BACKDROP_DELAY_MS = 90;
const BACKDROP_EASE = 'cubic-bezier(0.2, 0, 0, 1)';
const NUDGE_SETTLE_MS = 200;
const WORD_FADE_MS = 260;
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';
const REVEAL_ANIMATION_PREFIX = 'launch-';
const WORD_REVEAL_ANIMATIONS = new Set(['launch-lockup', 'launch-word']);
const QUICK_REVEAL_MS = 500;
const BRAND_ICON_SELECTOR = '[data-brand-icon]';

type IsCancelled = () => boolean;

interface LaunchParts {
  lockup: HTMLElement;
  tile: HTMLElement;
  word: HTMLElement;
  backdrop: HTMLElement;
  targetIcon: Element;
}

export function markLaunched(landed = false) {
  document.documentElement.dataset.launched = landed ? 'landed' : '';
}

function isOnScreen(element: Element): boolean {
  const { width, top, bottom } = element.getBoundingClientRect();
  return width > 0 && bottom > 0 && top < window.innerHeight;
}

function looksAlike(tile: Element, targetIcon: Element): boolean {
  return getComputedStyle(tile).backgroundColor === getComputedStyle(targetIcon).backgroundColor;
}

function findParts(screen: HTMLElement): LaunchParts | null {
  const lockup = screen.querySelector<HTMLElement>('[data-launch-lockup]');
  const tile = screen.querySelector<HTMLElement>(`[data-launch-tile] ${BRAND_ICON_SELECTOR}`);
  const word = screen.querySelector<HTMLElement>('[data-launch-word]');
  const backdrop = screen.querySelector<HTMLElement>('[data-launch-backdrop]');
  const targetIcon = document.querySelector(`${LAUNCH_TARGET_SELECTOR} ${BRAND_ICON_SELECTOR}`);
  if (!lockup || !tile || !word || !backdrop) return null;
  if (!targetIcon || !isOnScreen(targetIcon)) return null;
  if (!looksAlike(tile, targetIcon)) return null;
  if (typeof lockup.getAnimations !== 'function') return null;
  return { lockup, tile, word, backdrop, targetIcon };
}

function isRevealAnimation(animation: Animation): animation is CSSAnimation {
  return (
    'animationName' in animation &&
    String(animation.animationName).startsWith(REVEAL_ANIMATION_PREFIX)
  );
}

function skipReveal(reveal: Animation[], word: HTMLElement) {
  reveal.forEach((animation) => animation.cancel());
  word.style.animation = 'none';
  word.style.maskImage = 'none';
  word.style.webkitMaskImage = 'none';
}

function hurryWordReveal(wordReveal: CSSAnimation[]) {
  wordReveal
    .filter((animation) => Number(animation.currentTime) < REVEAL_DELAY_MS)
    .forEach((animation) => {
      animation.currentTime = REVEAL_DELAY_MS;
      animation.updatePlaybackRate(REVEAL_MS / QUICK_REVEAL_MS);
    });
}

async function finishReveal({ lockup, word }: LaunchParts): Promise<boolean> {
  const reveal = lockup.getAnimations({ subtree: true }).filter(isRevealAnimation);
  const wordReveal = reveal.filter((animation) =>
    WORD_REVEAL_ANIMATIONS.has(animation.animationName),
  );
  const isStuck = reveal.some((animation) => animation.playState === 'paused');
  if (wordReveal.length === 0 || isStuck) {
    skipReveal(reveal, word);
    return false;
  }
  hurryWordReveal(wordReveal);
  await Promise.all(reveal.map((animation) => animation.finished));
  return true;
}

export function settleNudge(tile: HTMLElement) {
  tile
    .getAnimations({ subtree: true })
    .filter((animation) => !isRevealAnimation(animation))
    .forEach((animation) => {
      const target = (animation.effect as KeyframeEffect | null)?.target;
      if (!(target instanceof Element)) return animation.cancel();
      const { transform, opacity } = getComputedStyle(target);
      animation.cancel();
      target.animate(
        [
          { transform, opacity },
          { transform: 'none', opacity: 1 },
        ],
        {
          duration: NUDGE_SETTLE_MS,
          easing: 'ease-out',
        },
      );
    });
}

function freezeLockup(lockup: HTMLElement): string {
  const transform = getComputedStyle(lockup).transform;
  lockup.style.transform = transform;
  lockup.style.animation = 'none';
  return transform;
}

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

export function landingTransform(
  tile: Box,
  tileShift: { e: number; f: number },
  target: Box,
): string {
  const layoutCenterX = tile.left + tile.width / 2 - tileShift.e;
  const layoutCenterY = tile.top + tile.height / 2 - tileShift.f;
  const shiftX = target.left + target.width / 2 - layoutCenterX;
  const shiftY = target.top + target.height / 2 - layoutCenterY;
  return `translate(${shiftX}px, ${shiftY}px) scale(${target.width / LAUNCH_MARK_SIZE})`;
}

async function fly(parts: LaunchParts, isRevealed: boolean) {
  const { lockup, tile, word, backdrop, targetIcon } = parts;
  settleNudge(tile);
  const from = freezeLockup(lockup);
  const to = landingTransform(
    tile.getBoundingClientRect(),
    new DOMMatrix(from === 'none' ? undefined : from),
    targetIcon.getBoundingClientRect(),
  );
  document.documentElement.dataset.launchLanding = '';
  const flight = lockup.animate([{ transform: from }, { transform: to }], {
    duration: FLIGHT_MS,
    easing: PUSH_EASE,
    fill: 'forwards',
  });
  if (!isRevealed) {
    word.animate([{ opacity: 0 }, { opacity: 1 }], { duration: WORD_FADE_MS, fill: 'both' });
  }
  backdrop.animate([{ opacity: 1 }, { opacity: 0 }], {
    duration: BACKDROP_MS,
    delay: BACKDROP_DELAY_MS,
    easing: BACKDROP_EASE,
    fill: 'forwards',
  });
  await flight.finished;
}

export async function landOnHeader(screen: HTMLElement, isCancelled: IsCancelled) {
  const parts = window.matchMedia(REDUCED_MOTION).matches ? null : findParts(screen);
  if (!parts) return markLaunched();
  try {
    const isRevealed = await finishReveal(parts);
    if (isCancelled()) return;
    await fly(parts, isRevealed);
    if (isCancelled()) return;
    markLaunched(true);
  } catch {
    if (!isCancelled()) markLaunched();
  } finally {
    delete document.documentElement.dataset.launchLanding;
  }
}
