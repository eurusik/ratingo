import { LAUNCH_MARK_SIZE } from '@/shared/lib';
import { landOnHeader, landingTransform } from './launch-handoff';

const HEADER_ICON = { left: 16, top: 66, width: 32, height: 32 };
const SPLASH_TILE = { left: 145, top: 381, width: LAUNCH_MARK_SIZE, height: LAUNCH_MARK_SIZE };
const DARK_TILE = 'rgb(24, 24, 27)';
const LIGHT_TILE = 'rgb(255, 255, 255)';

function landedTile(transform: string, layoutCenter: { x: number; y: number }) {
  const [, shiftX, shiftY, scale] = transform
    .match(/translate\((-?[\d.]+)px, (-?[\d.]+)px\) scale\(([\d.]+)\)/)!
    .map(Number);
  const size = LAUNCH_MARK_SIZE * scale;
  const centerX = layoutCenter.x + shiftX;
  const centerY = layoutCenter.y + shiftY;
  return { left: centerX - size / 2, top: centerY - size / 2, width: size, height: size };
}

describe('landingTransform', () => {
  it('puts the tile exactly over the header logo from rest', () => {
    const transform = landingTransform(SPLASH_TILE, { e: 0, f: 0 }, HEADER_ICON);

    expect(landedTile(transform, { x: 201, y: 437 })).toEqual(HEADER_ICON);
  });

  it('accounts for the shift the lockup already has after the word appears', () => {
    const revealedSize = 72;
    const tile = { left: 90, top: 401, width: revealedSize, height: revealedSize };

    const transform = landingTransform(tile, { e: -75, f: 0 }, HEADER_ICON);

    expect(landedTile(transform, { x: 201, y: 437 })).toEqual(HEADER_ICON);
  });
});

function box({ left, top, width, height }: typeof HEADER_ICON) {
  return { left, top, width, height, right: left + width, bottom: top + height } as DOMRect;
}

function renderSplashAndHeader({ headerTile = DARK_TILE, isHeaderVisible = true } = {}) {
  document.body.innerHTML = `
    <a data-launch-target><span data-brand-icon style="background-color: ${headerTile}"></span>Ratingo</a>
    <div data-launch-screen>
      <div data-launch-backdrop></div>
      <div data-launch-lockup>
        <span data-launch-tile><span data-brand-icon style="background-color: ${DARK_TILE}"></span></span>
        <span data-launch-word>Ratingo</span>
      </div>
    </div>`;
  const [headerIcon, splashTile] = document.querySelectorAll<HTMLElement>('[data-brand-icon]');
  jest
    .spyOn(headerIcon, 'getBoundingClientRect')
    .mockReturnValue(box(isHeaderVisible ? HEADER_ICON : { ...HEADER_ICON, width: 0 }));
  jest.spyOn(splashTile, 'getBoundingClientRect').mockReturnValue(box(SPLASH_TILE));
  return document.querySelector<HTMLElement>('[data-launch-screen]')!;
}

function fakeCssAnimation(animationName: string, currentTime: number) {
  return {
    animationName,
    currentTime,
    playState: 'running',
    finished: Promise.resolve(),
    cancel: jest.fn(),
    updatePlaybackRate: jest.fn(),
  } as unknown as CSSAnimation;
}

function preferReducedMotion(isReduced: boolean) {
  window.matchMedia = (query: string) =>
    ({ matches: isReduced && query === '(prefers-reduced-motion: reduce)' }) as MediaQueryList;
}

function launchState() {
  return document.documentElement.dataset.launched;
}

describe('landOnHeader', () => {
  const browserMatchMedia = window.matchMedia;
  const isNeverCancelled = () => false;

  beforeEach(() => {
    preferReducedMotion(false);
    Element.prototype.getAnimations = () => [];
    Element.prototype.animate = () => ({ finished: Promise.resolve() }) as unknown as Animation;
    globalThis.DOMMatrix = class {
      e = 0;
      f = 0;
    } as unknown as typeof DOMMatrix;
  });

  afterEach(() => {
    jest.restoreAllMocks();
    window.matchMedia = browserMatchMedia;
    delete document.documentElement.dataset.launched;
    delete document.documentElement.dataset.launchLanding;
    document.body.innerHTML = '';
  });

  it('flies the logo into the header and marks the landing', async () => {
    await landOnHeader(renderSplashAndHeader(), isNeverCancelled);

    expect(launchState()).toBe('landed');
    expect(document.documentElement.hasAttribute('data-launch-landing')).toBe(false);
  });

  it('fades instead when the header logo is not on screen', async () => {
    await landOnHeader(renderSplashAndHeader({ isHeaderVisible: false }), isNeverCancelled);

    expect(launchState()).toBe('');
  });

  it('fades instead when the header logo looks different, as in the light theme', async () => {
    await landOnHeader(renderSplashAndHeader({ headerTile: LIGHT_TILE }), isNeverCancelled);

    expect(launchState()).toBe('');
  });

  it('fades instead when the visitor prefers reduced motion', async () => {
    preferReducedMotion(true);

    await landOnHeader(renderSplashAndHeader(), isNeverCancelled);

    expect(launchState()).toBe('');
  });

  it('hurries the word in when the page is ready before it starts, instead of skipping it', async () => {
    const wordReveal = fakeCssAnimation('launch-word', 120);
    const lockupReveal = fakeCssAnimation('launch-lockup', 120);
    Element.prototype.getAnimations = () => [wordReveal, lockupReveal];

    await landOnHeader(renderSplashAndHeader(), isNeverCancelled);

    for (const animation of [wordReveal, lockupReveal]) {
      expect(animation.currentTime).toBe(500);
      expect(animation.updatePlaybackRate).toHaveBeenCalledWith(1.8);
    }
    expect(launchState()).toBe('landed');
  });

  it('lets a word that is already sliding in finish at its own pace', async () => {
    const wordReveal = fakeCssAnimation('launch-word', 800);
    Element.prototype.getAnimations = () => [wordReveal];

    await landOnHeader(renderSplashAndHeader(), isNeverCancelled);

    expect(wordReveal.currentTime).toBe(800);
    expect(wordReveal.updatePlaybackRate).not.toHaveBeenCalled();
  });

  it('leaves the page alone when the splash was taken down mid-flight', async () => {
    await landOnHeader(renderSplashAndHeader(), () => true);

    expect(launchState()).toBeUndefined();
  });
});
