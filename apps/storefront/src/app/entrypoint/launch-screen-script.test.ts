import { LAUNCH_INTRO_ATTRIBUTE, markLaunchIntroSeen } from '@/shared/lib';
import { LAUNCH_SCREEN_SCRIPT } from './launch-screen-style';

const PIXEL_SCREEN_HEIGHT = 915;

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)';

function runOn(userAgent: string, isInstalled: boolean, prefersReducedMotion = false) {
  jest.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue(userAgent);
  jest.spyOn(window.screen, 'height', 'get').mockReturnValue(PIXEL_SCREEN_HEIGHT);
  window.matchMedia = (query: string) =>
    ({
      matches: query.includes('reduced-motion')
        ? prefersReducedMotion
        : isInstalled && query === '(display-mode: standalone)',
    }) as MediaQueryList;
  new Function(LAUNCH_SCREEN_SCRIPT)();
}

function screenHeight() {
  return document.documentElement.style.getPropertyValue('--launch-screen-height');
}

function isIntroExpected() {
  return document.documentElement.hasAttribute(LAUNCH_INTRO_ATTRIBUTE);
}

function isMarkedAndroid() {
  return document.documentElement.hasAttribute('data-launch-android');
}

describe('LAUNCH_SCREEN_SCRIPT', () => {
  const browserMatchMedia = window.matchMedia;

  afterEach(() => {
    jest.restoreAllMocks();
    window.matchMedia = browserMatchMedia;
    document.documentElement.style.removeProperty('--launch-screen-height');
    delete document.documentElement.dataset.launchAndroid;
    delete document.documentElement.dataset.launchPlay;
    document.documentElement.removeAttribute(LAUNCH_INTRO_ATTRIBUTE);
    localStorage.clear();
    window.history.replaceState(null, '', '/');
  });

  it('reveals the page behind the splash only after the first frame', () => {
    const frames: FrameRequestCallback[] = [];
    jest
      .spyOn(window, 'requestAnimationFrame')
      .mockImplementation((onFrame) => frames.push(onFrame));
    const isPageRevealed = () => document.documentElement.hasAttribute('data-launch-play');

    runOn(IPHONE, true);
    frames.shift()?.(0);
    expect(isPageRevealed()).toBe(false);

    frames.shift()?.(16);
    expect(isPageRevealed()).toBe(true);
  });

  it('gives the Android splash geometry to CSS in an installed Android app', () => {
    runOn('Mozilla/5.0 (Linux; Android 16; Pixel 9)', true);

    expect(isMarkedAndroid()).toBe(true);
    expect(screenHeight()).toBe('915px');
  });

  it('leaves the mark centred on iOS, where the launch image already matches', () => {
    runOn(IPHONE, true);

    expect(isMarkedAndroid()).toBe(false);
    expect(screenHeight()).toBe('');
  });

  it('leaves the mark centred in an Android browser tab', () => {
    runOn('Mozilla/5.0 (Linux; Android 16; Pixel 9)', false);

    expect(isMarkedAndroid()).toBe(false);
  });

  it('expects the intro on the very first open', () => {
    runOn(IPHONE, true);

    expect(isIntroExpected()).toBe(true);
  });

  it('expects no intro once it has been seen', () => {
    markLaunchIntroSeen();

    runOn(IPHONE, true);

    expect(isIntroExpected()).toBe(false);
  });

  it('expects no intro when the visitor prefers reduced motion', () => {
    runOn(IPHONE, true, true);

    expect(isIntroExpected()).toBe(false);
  });

  it('expects no intro when the app opens on another page', () => {
    window.history.replaceState(null, '', '/shows/outside');

    runOn(IPHONE, true);

    expect(isIntroExpected()).toBe(false);
  });
});
