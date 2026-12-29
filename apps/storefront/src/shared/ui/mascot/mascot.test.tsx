import { act, fireEvent, render, waitFor } from '@testing-library/react';
import { animateMascot } from './animate-mascot';
import { Mascot } from './mascot';

jest.mock('./animate-mascot', () => ({ animateMascot: jest.fn() }));

const mockedAnimate = jest.mocked(animateMascot);
const originalMatchMedia = window.matchMedia;

function preferReducedMotion() {
  window.matchMedia = (query) => ({ ...originalMatchMedia(query), matches: true });
}

function pretendImagesAreLoaded() {
  jest.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true);
}

const stageOf = (container: HTMLElement) => container.firstElementChild as HTMLElement;

const pictureOf = (container: HTMLElement) => container.querySelector('img') as HTMLImageElement;

async function expectFadeIn(stage: HTMLElement) {
  await waitFor(() => expect(Number(stage.style.opacity)).toBeGreaterThan(0), { interval: 5 });
  expect(Number(stage.style.opacity)).toBeLessThan(1);
  await waitFor(() => expect(stage).not.toHaveClass('opacity-0'));
  expect(stage.style.opacity).toBe('');
}

const loadNever = () => new Promise<void>(() => undefined);

describe('Mascot', () => {
  beforeEach(() => mockedAnimate.mockReset().mockImplementation(loadNever));
  afterEach(() => {
    window.matchMedia = originalMatchMedia;
    jest.restoreAllMocks();
  });

  it('fades in when the picture arrives, not before', async () => {
    const { container } = render(<Mascot pose="calm" opening="greeting" />);
    expect(stageOf(container)).toHaveClass('opacity-0');
    expect(stageOf(container).style.opacity).toBe('');

    fireEvent.load(pictureOf(container));

    await expectFadeIn(stageOf(container));
  });

  it('fades in when the living art arrives before the picture', async () => {
    let mountArt: () => void = () => undefined;
    mockedAnimate.mockReturnValue(new Promise((resolve) => (mountArt = resolve)));
    const { container } = render(<Mascot pose="count" opening="greeting" />);
    expect(stageOf(container)).toHaveClass('opacity-0');

    await act(async () => mountArt());

    await expectFadeIn(stageOf(container));
  });

  it('fades in when the picture arrived before the page came alive', async () => {
    pretendImagesAreLoaded();

    const { container } = render(<Mascot pose="dream" opening="greeting" />);

    await expectFadeIn(stageOf(container));
  });

  it('is there at once on the next visit and does not fade again', async () => {
    const firstVisit = render(<Mascot pose="box" opening="greeting" />);
    fireEvent.load(pictureOf(firstVisit.container));
    await expectFadeIn(stageOf(firstVisit.container));
    firstVisit.unmount();

    const { container } = render(<Mascot pose="box" opening="greeting" />);
    expect(stageOf(container)).not.toHaveClass('opacity-0');
    await act(async () => void fireEvent.load(pictureOf(container)));

    expect(stageOf(container).style.opacity).toBe('');
  });

  it('waits for the new picture when the pose changes', async () => {
    const { container, rerender } = render(<Mascot pose="wave" />);
    fireEvent.load(pictureOf(container));
    await expectFadeIn(stageOf(container));

    rerender(<Mascot pose="search" />);

    expect(stageOf(container)).toHaveClass('opacity-0');
  });

  it('appears without a fade for people who prefer reduced motion', async () => {
    preferReducedMotion();
    const { container } = render(<Mascot pose="star" opening="greeting" />);
    expect(stageOf(container)).toHaveClass('opacity-0');

    fireEvent.load(pictureOf(container));

    await waitFor(() => expect(stageOf(container)).not.toHaveClass('opacity-0'));
    expect(stageOf(container).style.opacity).toBe('');
  });

  it('keeps the still picture when the animation fails to load', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    mockedAnimate.mockRejectedValue(new Error('offline'));
    const { container } = render(<Mascot pose="joy" opening="entrance" />);

    await waitFor(() => expect(warn).toHaveBeenCalledTimes(1));

    expect(container.querySelector('img')).toHaveStyle({ animation: 'none' });
  });

  it('stays still for people who prefer reduced motion', () => {
    preferReducedMotion();

    const { container } = render(<Mascot pose="joy" opening="entrance" />);

    expect(mockedAnimate).not.toHaveBeenCalled();
    expect(container.querySelector('img')).toHaveStyle({ animation: 'none' });
  });

  it('keeps the picture hidden while the entrance is loading', () => {
    const { container } = render(<Mascot pose="joy" opening="entrance" />);

    expect(container.querySelector('img')).toHaveClass('animate-mascot-reveal');
    expect(container.querySelector('img')).not.toHaveStyle({ animation: 'none' });
  });

  it.each([
    { opening: 'entrance', opacity: '0', plays: 'entrance' },
    { opening: 'entrance', opacity: '1', plays: undefined },
    { opening: 'greeting', opacity: '1', plays: 'greeting' },
    { opening: undefined, opacity: '1', plays: undefined },
  ] as const)(
    'plays $plays when asked for $opening with picture opacity $opacity',
    ({ opening, opacity, plays }) => {
      render(<Mascot pose="grumpy" opening={opening} />);
      const [{ picture, pickOpening }] = mockedAnimate.mock.calls[0];

      picture.style.opacity = opacity;

      expect(pickOpening()).toBe(plays);
    },
  );

  it('does not hold a seated mascot back for an entrance', () => {
    const { container } = render(<Mascot pose="calm" opening="greeting" />);

    expect(container.querySelector('img')).not.toHaveClass('animate-mascot-reveal');
  });

  it('stops the animation when it leaves the page', () => {
    const { unmount } = render(<Mascot pose="grumpy" />);
    const [, , signal] = mockedAnimate.mock.calls[0];

    unmount();

    expect(signal.aborted).toBe(true);
  });

  it('is hidden from screen readers', () => {
    const { container } = render(<Mascot pose="sleep" />);

    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true');
  });

  it('waits below the fold until the viewer scrolls to it', () => {
    let scrollTo: (isIntersecting: boolean) => void = () => undefined;
    const original = window.IntersectionObserver;
    window.IntersectionObserver = class {
      constructor(onChange: IntersectionObserverCallback) {
        scrollTo = (isIntersecting) =>
          onChange([{ isIntersecting } as IntersectionObserverEntry], this as never);
      }
      observe = jest.fn();
      disconnect = jest.fn();
    } as never;

    const { container } = render(<Mascot pose="curious" isBelowFold />);
    scrollTo(false);
    expect(mockedAnimate).not.toHaveBeenCalled();
    expect(container.querySelector('img')).toHaveAttribute('loading', 'lazy');

    scrollTo(true);
    expect(mockedAnimate).toHaveBeenCalledTimes(1);
    window.IntersectionObserver = original;
  });
});
