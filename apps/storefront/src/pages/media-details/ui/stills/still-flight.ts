import { pixelsOf, prefersReducedMotion } from '@/shared/lib';
import { toTransform, viewOver } from './still-view';

const OPENING_MS = 320;
const CLOSING_MS = 280;
const FADE_MS = 180;
const FLIGHT_EASING = 'cubic-bezier(0.32, 0.72, 0, 1)';
const AWAY_SCALE = 0.96;

interface FlightParts {
  stage: HTMLElement;
  picture: HTMLElement | null;
  curtain: HTMLElement;
  bars: HTMLElement;
  frame: HTMLElement | undefined;
}

async function play(
  element: HTMLElement,
  keyframes: Keyframe[],
  options: KeyframeAnimationOptions,
): Promise<void> {
  if (typeof element.animate !== 'function') return;
  await element.animate(keyframes, { easing: FLIGHT_EASING, ...options }).finished.catch(() => {});
}

function placeOver(frame: HTMLElement, picture: HTMLElement, stage: HTMLElement) {
  const size = { width: picture.offsetWidth, height: picture.offsetHeight };
  const view = viewOver(frame.getBoundingClientRect(), size, stage.getBoundingClientRect());
  const radius = pixelsOf(getComputedStyle(frame).borderTopLeftRadius) / view.scale;
  return {
    position: { transform: toTransform(view) },
    corners: { borderRadius: `${radius}px` },
  };
}

export function playLeaving(picture: HTMLElement): Promise<void> {
  const away = prefersReducedMotion() ? {} : { transform: `scale(${AWAY_SCALE})` };
  return play(picture, [{ ...away, opacity: 0 }], { duration: FADE_MS, fill: 'forwards' });
}

export function playAppearing(picture: HTMLElement): Promise<void> {
  return play(picture, [{ opacity: 0 }, { opacity: 1 }], { duration: FADE_MS });
}

export async function playOpening({ stage, picture, curtain, bars, frame }: FlightParts) {
  const isCalm = prefersReducedMotion();
  const duration = isCalm ? FADE_MS : OPENING_MS;
  const appear = [{ opacity: 0 }, { opacity: 1 }];
  const moves = [play(curtain, appear, { duration }), play(bars, appear, { duration })];
  if (picture && frame && !isCalm) {
    const { position, corners } = placeOver(frame, picture, stage);
    moves.push(
      play(picture, [position, { transform: 'none' }], { duration }),
      play(picture, [corners, {}], { duration }),
    );
  } else if (picture) {
    moves.push(play(picture, appear, { duration }));
  }
  await Promise.all(moves);
}

export async function playClosing({ stage, picture, curtain, bars, frame }: FlightParts) {
  const isCalm = prefersReducedMotion();
  const options = { duration: isCalm ? FADE_MS : CLOSING_MS, fill: 'forwards' } as const;
  const disappear = [{ opacity: 0 }];
  const moves = [play(curtain, disappear, options), play(bars, disappear, options)];
  if (picture && frame && !isCalm) {
    const { position, corners } = placeOver(frame, picture, stage);
    moves.push(play(picture, [position], options), play(picture, [corners], options));
  } else if (picture) {
    const away = isCalm ? {} : { transform: `${picture.style.transform} scale(${AWAY_SCALE})` };
    moves.push(play(picture, [{ ...away, opacity: 0 }], options));
  }
  await Promise.all(moves);
}
