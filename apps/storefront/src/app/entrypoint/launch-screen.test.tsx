import { act, render } from '@testing-library/react';
import { LaunchReadySignal } from '@/shared/lib';
import { LaunchScreen } from './launch-screen';

const browserMatchMedia = window.matchMedia;

function displayAsInstalledApp(isInstalled: boolean) {
  window.matchMedia = (query: string) =>
    ({
      ...browserMatchMedia(query),
      matches: isInstalled && query === '(display-mode: standalone)',
    }) as MediaQueryList;
}

function isLaunched() {
  return document.documentElement.hasAttribute('data-launched');
}

describe('LaunchScreen', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    delete document.documentElement.dataset.launched;
    delete document.documentElement.dataset.launchActive;
    delete document.documentElement.dataset.launchReady;
    window.history.replaceState(null, '', '/');
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
    window.matchMedia = browserMatchMedia;
  });

  it('lets a browser tab through at once', () => {
    displayAsInstalledApp(false);

    render(<LaunchScreen />);

    expect(isLaunched()).toBe(true);
  });

  it('holds the start page until it has hydrated and the main thread goes calm', () => {
    displayAsInstalledApp(true);

    render(<LaunchScreen />);
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(isLaunched()).toBe(false);

    render(<LaunchReadySignal />);
    act(() => {
      jest.advanceTimersByTime(100);
    });

    expect(isLaunched()).toBe(true);
  });

  it('lets the start page go at the hold limit even if it never reports ready', () => {
    displayAsInstalledApp(true);

    render(<LaunchScreen />);
    act(() => {
      jest.advanceTimersByTime(2500);
    });

    expect(isLaunched()).toBe(true);
  });

  it('only waits for the main thread on pages other than the start page', () => {
    displayAsInstalledApp(true);
    window.history.replaceState(null, '', '/shows/outside');

    render(<LaunchScreen />);
    act(() => {
      jest.advanceTimersByTime(100);
    });

    expect(isLaunched()).toBe(true);
  });

  it('takes over from the CSS fallback while it holds the installed app', () => {
    displayAsInstalledApp(true);

    render(<LaunchScreen />);

    expect(document.documentElement.hasAttribute('data-launch-active')).toBe(true);
  });

  it('lets the app through at once when it mounts after the CSS fallback gave up', () => {
    displayAsInstalledApp(true);
    jest.spyOn(performance, 'now').mockReturnValue(5000);

    render(<LaunchScreen />);

    expect(isLaunched()).toBe(true);
    expect(document.documentElement.hasAttribute('data-launch-active')).toBe(false);
  });

  it('stops watching frames when it unmounts', () => {
    displayAsInstalledApp(true);

    const { unmount } = render(<LaunchScreen />);
    unmount();
    act(() => {
      jest.advanceTimersByTime(5000);
    });

    expect(isLaunched()).toBe(false);
  });
});
