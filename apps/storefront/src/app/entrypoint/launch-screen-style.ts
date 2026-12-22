import { HOME_ROUTE } from '@/shared/config';
import {
  APP_THEME_COLOR,
  LAUNCH_INTRO_ATTRIBUTE,
  LAUNCH_INTRO_EDITION,
  LAUNCH_INTRO_SEEN_KEY,
  LAUNCH_MARK_SIZE,
  LAUNCH_SCREENS,
  launchScreenMedia,
} from '@/shared/lib';
import { BRAND_LOCKUP } from '@/shared/ui';

export const STANDALONE_DISPLAY = '(display-mode: standalone)';
export const REVEAL_DELAY_MS = 500;
export const REVEAL_MS = 900;
export const GIVE_UP_MS = 4000;
export const PUSH_EASE = 'cubic-bezier(0.32, 0.72, 0, 1)';

const REVEALED_MARK_SIZE = 72;
const WORD_SLIDE = 10;
const WORD_BLUR = 3;

const NUDGE_MS = 1600;
const NUDGE_SHIFT = 3;
const TILE_SETTLE_MS = 420;
const LABEL_FADE_MS = 320;
const ANDROID_SPLASH_ICON_SIZE = 128;
const ANDROID_SPLASH_TILE_COLOR = '#121214';
const ANDROID_SPLASH_MARK_RATIO = 0.962;
const ANDROID_SPLASH_LABEL_SIZE = 21.3;
const ANDROID_SPLASH_ICON_LIFT = 2.7;
const ANDROID_SPLASH_LABEL_BASELINE = 81;
const ROBOTO_BASELINE_RATIO = 0.842;
const ANDROID_GESTURE_BAR = 24;

const LOCKUP_SCALE = LAUNCH_MARK_SIZE / BRAND_LOCKUP.iconSize;
const ANDROID_TILE_SCALE = ANDROID_SPLASH_ICON_SIZE / LAUNCH_MARK_SIZE;
const ANDROID_MARK_SCALE = ANDROID_SPLASH_MARK_RATIO / ANDROID_TILE_SCALE;
export const TILE_RING_WIDTH = LOCKUP_SCALE;
export const TILE_RING_OPACITY = 0.1;
const TILE_RING = `inset 0 0 0 ${TILE_RING_WIDTH}px color-mix(in oklab, var(--foreground) ${TILE_RING_OPACITY * 100}%, transparent)`;
const REVEALED_SCALE = REVEALED_MARK_SIZE / LAUNCH_MARK_SIZE;
const HALF_MARK = LAUNCH_MARK_SIZE / 2;

const SCREEN_HEIGHT_RULES = LAUNCH_SCREENS.map(
  (screen) =>
    `@media ${STANDALONE_DISPLAY} and ${launchScreenMedia(screen)} { [data-launch-screen], [data-launch-cover] { height: ${screen.height}px; } }`,
).join('\n');

export const LAUNCH_SCREEN_STYLE = `
[data-launch-screen], [data-launch-cover] { display: none; }
@media ${STANDALONE_DISPLAY} {
  [data-launch-screen] {
    position: fixed;
    top: 0;
    left: 0;
    width: 100%;
    height: 100lvh;
    z-index: 2147483647;
    display: block;
    overflow: hidden;
    transition: opacity 240ms ease-out, visibility 0s linear 240ms;
    animation: launch-screen-give-up 0s linear ${GIVE_UP_MS}ms forwards;
  }
  [data-launch-cover] {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100lvh;
    z-index: 2147483646;
    display: block;
    background-color: ${APP_THEME_COLOR};
    animation: launch-screen-give-up 0s linear ${GIVE_UP_MS}ms forwards;
  }
  :root:not([data-launch-play]) body > :not([data-launch-screen], [data-launch-cover]) { display: none; }
  :root[data-launch-active] [data-launch-screen],
  :root[data-launch-active] [data-launch-cover] { animation: none; }
  :root[data-launch-landing] [data-launch-cover],
  :root[data-launched] [data-launch-cover] { display: none; }
  :root[data-launched] [data-launch-screen] {
    opacity: 0;
    visibility: hidden;
    pointer-events: none;
  }
  :root[data-launched='landed'] [data-launch-screen] { transition: none; }
  :root[data-launch-landing] [data-launch-target] { visibility: hidden; }
}
${SCREEN_HEIGHT_RULES}
[data-launch-backdrop] {
  position: absolute;
  inset: 0;
  background-color: ${APP_THEME_COLOR};
}
[data-launch-film] {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
[data-launch-lockup] {
  position: absolute;
  left: 50%;
  top: 50%;
  margin: -${HALF_MARK}px 0 0 -${HALF_MARK}px;
  display: flex;
  align-items: center;
  transform-origin: ${HALF_MARK}px ${HALF_MARK}px;
}
[data-launch-tile] { position: relative; }
[data-launch-tile]::before {
  content: '';
  position: absolute;
  inset: ${(LAUNCH_MARK_SIZE - ANDROID_SPLASH_ICON_SIZE) / 2}px;
  background-color: ${ANDROID_SPLASH_TILE_COLOR};
  opacity: 0;
}
[data-launch-tile] > span { position: relative; box-shadow: ${TILE_RING}; }
[data-launch-tile] svg { position: relative; }
[data-launch-tile] > span::before {
  content: '';
  position: absolute;
  inset: 0;
  background-color: ${ANDROID_SPLASH_TILE_COLOR};
  opacity: 0;
}
[data-launch-label] { display: none; }
:root[data-launch-android] [data-launch-lockup] {
  top: calc(100lvh + ${ANDROID_GESTURE_BAR - ANDROID_SPLASH_ICON_LIFT}px - var(--launch-screen-height) / 2);
}
:root[data-launch-android] [data-launch-label] {
  display: block;
  position: absolute;
  left: 0;
  right: 0;
  top: calc(100lvh + ${ANDROID_GESTURE_BAR - ANDROID_SPLASH_LABEL_BASELINE - ANDROID_SPLASH_LABEL_SIZE * ROBOTO_BASELINE_RATIO}px);
  text-align: center;
  color: #fff;
  font: 400 ${ANDROID_SPLASH_LABEL_SIZE}px/1 Roboto, system-ui, sans-serif;
}
[data-launch-word] {
  padding-left: ${BRAND_LOCKUP.gap * LOCKUP_SCALE}px;
  color: var(--foreground);
  font-size: ${BRAND_LOCKUP.fontSize * LOCKUP_SCALE}px;
  line-height: ${BRAND_LOCKUP.lineHeight * LOCKUP_SCALE}px;
  font-weight: ${BRAND_LOCKUP.fontWeight};
  letter-spacing: ${BRAND_LOCKUP.letterSpacingEm}em;
  white-space: nowrap;
  -webkit-mask-image: linear-gradient(90deg, #000 40%, transparent 66%);
  mask-image: linear-gradient(90deg, #000 40%, transparent 66%);
  -webkit-mask-size: 300% 100%;
  mask-size: 300% 100%;
  -webkit-mask-repeat: no-repeat;
  mask-repeat: no-repeat;
  -webkit-mask-position: 100% 0;
  mask-position: 100% 0;
}
@media ${STANDALONE_DISPLAY} and (prefers-reduced-motion: no-preference) {
  :root[data-launch-play] [data-launch-tile] svg > :last-child {
    transform-box: fill-box;
    transform-origin: center;
    animation: splash-nudge ${NUDGE_MS}ms ease-in-out infinite;
  }
  :root[data-launch-android] [data-launch-tile] > span {
    animation: launch-tile-settle ${TILE_SETTLE_MS}ms ${PUSH_EASE} backwards paused;
  }
  :root[data-launch-android] [data-launch-tile]::before,
  :root[data-launch-android] [data-launch-tile] > span::before {
    animation: launch-tile-cover ${TILE_SETTLE_MS}ms ${PUSH_EASE} backwards paused;
  }
  :root[data-launch-android] [data-launch-tile] svg {
    animation: launch-mark-settle ${TILE_SETTLE_MS}ms ${PUSH_EASE} backwards paused;
  }
  :root[data-launch-android] [data-launch-label] {
    animation: launch-label-out ${LABEL_FADE_MS}ms ease-out forwards paused;
  }
  :root[data-launch-android][data-launch-play] [data-launch-tile]::before,
  :root[data-launch-android][data-launch-play] [data-launch-tile] > span,
  :root[data-launch-android][data-launch-play] [data-launch-tile] > span::before,
  :root[data-launch-android][data-launch-play] [data-launch-tile] svg,
  :root[data-launch-android][data-launch-play] [data-launch-label] {
    animation-play-state: running;
  }
  :root[data-launch-play]:not([${LAUNCH_INTRO_ATTRIBUTE}]) [data-launch-lockup] {
    animation: launch-lockup ${REVEAL_MS}ms ${PUSH_EASE} ${REVEAL_DELAY_MS}ms both;
  }
  :root[data-launch-play]:not([${LAUNCH_INTRO_ATTRIBUTE}]) [data-launch-word] {
    animation: launch-word ${REVEAL_MS}ms ${PUSH_EASE} ${REVEAL_DELAY_MS}ms both;
  }
}
@keyframes launch-lockup {
  from { transform: translateX(0px) scale(1); }
  to { transform: translateX(calc(${-REVEALED_SCALE} * (50% - ${HALF_MARK}px))) scale(${REVEALED_SCALE}); }
}
@keyframes launch-word {
  from {
    -webkit-mask-position: 100% 0;
    mask-position: 100% 0;
    transform: translateX(${-WORD_SLIDE * LOCKUP_SCALE}px);
    filter: blur(${WORD_BLUR * LOCKUP_SCALE}px);
  }
  to {
    -webkit-mask-position: 0% 0;
    mask-position: 0% 0;
    transform: translateX(0px);
    filter: blur(0px);
  }
}
@keyframes launch-tile-settle {
  from { transform: scale(${ANDROID_TILE_SCALE}); }
}
@keyframes launch-tile-cover {
  from { opacity: 1; }
}
@keyframes launch-mark-settle {
  from { transform: scale(${ANDROID_MARK_SCALE}); }
}
@keyframes launch-label-out {
  to { opacity: 0; }
}
@keyframes splash-nudge {
  50% { transform: translateX(${NUDGE_SHIFT}px); opacity: 0.75; }
}
@keyframes launch-screen-give-up {
  to { opacity: 0; visibility: hidden; pointer-events: none; }
}
`;

const EXPECT_INTRO = `try{if(location.pathname===${JSON.stringify(HOME_ROUTE)}&&matchMedia('${STANDALONE_DISPLAY}').matches&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&localStorage.getItem(${JSON.stringify(LAUNCH_INTRO_SEEN_KEY)})!==${JSON.stringify(LAUNCH_INTRO_EDITION)})root.setAttribute('${LAUNCH_INTRO_ATTRIBUTE}','')}catch(error){}`;

export const LAUNCH_SCREEN_SCRIPT = `(function(){var root=document.documentElement;${EXPECT_INTRO}if(/Android/.test(navigator.userAgent)&&matchMedia('${STANDALONE_DISPLAY}').matches){root.setAttribute('data-launch-android','');root.style.setProperty('--launch-screen-height',screen.height+'px')}requestAnimationFrame(function(){requestAnimationFrame(function(){root.setAttribute('data-launch-play','')})})})();`;
