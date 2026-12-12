import { LAUNCH_SCREEN_SCRIPT } from './launch-screen-style';

const PIXEL_SCREEN_HEIGHT = 915;

function runOn(userAgent: string, isInstalled: boolean) {
  jest.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue(userAgent);
  jest.spyOn(window.screen, 'height', 'get').mockReturnValue(PIXEL_SCREEN_HEIGHT);
  window.matchMedia = (query: string) =>
    ({ matches: isInstalled && query === '(display-mode: standalone)' }) as MediaQueryList;
  new Function(LAUNCH_SCREEN_SCRIPT)();
}

function screenHeight() {
  return document.documentElement.style.getPropertyValue('--launch-screen-height');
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
  });

  it('gives the Android splash geometry to CSS in an installed Android app', () => {
    runOn('Mozilla/5.0 (Linux; Android 16; Pixel 9)', true);

    expect(isMarkedAndroid()).toBe(true);
    expect(screenHeight()).toBe('915px');
  });

  it('leaves the mark centred on iOS, where the launch image already matches', () => {
    runOn('Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)', true);

    expect(isMarkedAndroid()).toBe(false);
    expect(screenHeight()).toBe('');
  });

  it('leaves the mark centred in an Android browser tab', () => {
    runOn('Mozilla/5.0 (Linux; Android 16; Pixel 9)', false);

    expect(isMarkedAndroid()).toBe(false);
  });
});
