const DIVE_MS = 550;
const POSTERS_APPEAR_AT_MS = 100;
const POSTERS_SHOWN_AT_MS = 420;
const PAGES_START_MS = 950;
const PAGES_END_MS = 2000;
const PULL_OUT_AT_MS = 1550;
const PULL_OUT_END_MS = 2300;
const FLOOD_AT_MS = 2450;

export const INTRO_MS = 2800;

export interface IntroFrame {
  zoom: number;
  postersOpacity: number;
  page: number;
  flood: number;
}

function progress(elapsed: number, from: number, to: number): number {
  return Math.min(1, Math.max(0, (elapsed - from) / (to - from)));
}

function easeInOutCubic(value: number): number {
  return value < 0.5 ? 4 * value ** 3 : 1 - (2 - 2 * value) ** 3 / 2;
}

function easeInOutSine(value: number): number {
  return (1 - Math.cos(Math.PI * value)) / 2;
}

export function introFrameAt(elapsed: number, posterCount: number): IntroFrame {
  const dive = easeInOutCubic(progress(elapsed, 0, DIVE_MS));
  const pullOut = easeInOutCubic(progress(elapsed, PULL_OUT_AT_MS, PULL_OUT_END_MS));

  return {
    zoom: dive - pullOut,
    postersOpacity: easeInOutSine(progress(elapsed, POSTERS_APPEAR_AT_MS, POSTERS_SHOWN_AT_MS)),
    page: easeInOutSine(progress(elapsed, PAGES_START_MS, PAGES_END_MS)) * (posterCount - 1),
    flood: easeInOutSine(progress(elapsed, FLOOD_AT_MS, INTRO_MS)),
  };
}
