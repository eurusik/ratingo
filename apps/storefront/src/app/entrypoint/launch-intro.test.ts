import {
  LAUNCH_INTRO_ATTRIBUTE,
  isLaunchIntroPlanned,
  markLaunchIntroSeen,
  readLaunchIntroPosters,
  whenLaunchIntroPlanned,
} from '@/shared/lib';
import { playLaunchIntro } from './launch-intro';
import { playIntroFilm } from './launch-intro-film';

jest.mock('./launch-intro-film', () => ({ playIntroFilm: jest.fn() }));
jest.mock('@/shared/lib', () => ({
  ...jest.requireActual('@/shared/lib'),
  isLaunchIntroPlanned: jest.fn(),
  markLaunchIntroSeen: jest.fn(),
  readLaunchIntroPosters: jest.fn(),
  whenLaunchIntroPlanned: jest.fn(),
}));

const POSTERS = [new Blob(['a']), new Blob(['b']), new Blob(['c'])];
const root = document.documentElement;

function renderScreen(tileAnimations: Partial<Animation>[] = []) {
  document.body.innerHTML =
    '<div data-launch-screen><span data-launch-tile><span data-brand-icon></span></span></div>';
  const tile = document.querySelector<HTMLElement>('[data-brand-icon]')!;
  tile.getAnimations = () => tileAnimations as Animation[];
  return document.querySelector<HTMLElement>('[data-launch-screen]')!;
}

describe('playLaunchIntro', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.mocked(isLaunchIntroPlanned).mockReturnValue(true);
    jest.mocked(whenLaunchIntroPlanned).mockResolvedValue();
    jest.mocked(readLaunchIntroPosters).mockResolvedValue(POSTERS);
    jest.mocked(playIntroFilm).mockResolvedValue();
    root.setAttribute(LAUNCH_INTRO_ATTRIBUTE, '');
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
    root.removeAttribute(LAUNCH_INTRO_ATTRIBUTE);
  });

  it('plays the film once and hands the logo back to the splash', async () => {
    const screen = renderScreen();
    const { signal } = new AbortController();

    await playLaunchIntro(screen, signal);

    const tile = screen.querySelector('[data-brand-icon]');
    expect(playIntroFilm).toHaveBeenCalledWith(screen, tile, POSTERS, signal);
    expect(markLaunchIntroSeen).toHaveBeenCalledTimes(1);
    expect(root.hasAttribute(LAUNCH_INTRO_ATTRIBUTE)).toBe(false);
  });

  it('falls back to the usual splash when a poster is missing', async () => {
    jest.mocked(readLaunchIntroPosters).mockRejectedValue(new Error('missing'));

    await playLaunchIntro(renderScreen(), new AbortController().signal);

    expect(playIntroFilm).not.toHaveBeenCalled();
    expect(markLaunchIntroSeen).not.toHaveBeenCalled();
    expect(root.hasAttribute(LAUNCH_INTRO_ATTRIBUTE)).toBe(false);
  });

  it('waits on the first open until the posters are ready', async () => {
    let endPlanning = () => {};
    jest.mocked(isLaunchIntroPlanned).mockReturnValue(false);
    jest.mocked(whenLaunchIntroPlanned).mockReturnValue(
      new Promise((resolve) => {
        endPlanning = resolve;
      }),
    );
    jest.spyOn(performance, 'now').mockReturnValue(1000);

    const intro = playLaunchIntro(renderScreen(), new AbortController().signal);
    expect(readLaunchIntroPosters).not.toHaveBeenCalled();
    endPlanning();
    await intro;

    expect(playIntroFilm).toHaveBeenCalledTimes(1);
  });

  it('opens with the usual splash when the first posters take too long', async () => {
    jest.useFakeTimers();
    jest.mocked(isLaunchIntroPlanned).mockReturnValue(false);
    jest.mocked(whenLaunchIntroPlanned).mockReturnValue(new Promise(() => {}));
    jest.spyOn(performance, 'now').mockReturnValue(1000);

    const intro = playLaunchIntro(renderScreen(), new AbortController().signal);
    await jest.advanceTimersByTimeAsync(2400);
    expect(root.hasAttribute(LAUNCH_INTRO_ATTRIBUTE)).toBe(true);
    await jest.advanceTimersByTimeAsync(200);
    await intro;

    expect(playIntroFilm).not.toHaveBeenCalled();
    expect(markLaunchIntroSeen).not.toHaveBeenCalled();
    expect(root.hasAttribute(LAUNCH_INTRO_ATTRIBUTE)).toBe(false);
  });

  it('does not wait forever for a logo animation that is stuck', async () => {
    jest.useFakeTimers();
    const stuck = {
      animationName: 'launch-tile-settle',
      finished: new Promise<Animation>(() => {}),
    };

    const intro = playLaunchIntro(renderScreen([stuck]), new AbortController().signal);
    await jest.advanceTimersByTimeAsync(3000);
    await intro;

    expect(playIntroFilm).not.toHaveBeenCalled();
    expect(root.hasAttribute(LAUNCH_INTRO_ATTRIBUTE)).toBe(false);
  });

  it('leaves the page alone when the launch is cancelled', async () => {
    const launch = new AbortController();
    launch.abort();

    await playLaunchIntro(renderScreen(), launch.signal);

    expect(playIntroFilm).not.toHaveBeenCalled();
    expect(root.hasAttribute(LAUNCH_INTRO_ATTRIBUTE)).toBe(true);
  });
});
