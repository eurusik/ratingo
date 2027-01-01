import { act, renderHook } from '@testing-library/react';
import { usePendingWhileMoving } from './pending-while-moving';

const FRAMES_MS = 50;

function slide() {
  document.documentElement.setAttribute('data-nav-transition', 'nav-forward');
}

function finishSlide() {
  document.documentElement.removeAttribute('data-nav-transition');
  act(() => jest.advanceTimersByTime(FRAMES_MS));
}

beforeEach(() => jest.useFakeTimers());

afterEach(() => {
  document.documentElement.removeAttribute('data-nav-transition');
  jest.useRealTimers();
});

describe('usePendingWhileMoving', () => {
  it('keeps the placeholder until the slide that data arrived in has ended', () => {
    slide();
    const { result, rerender } = renderHook(usePendingWhileMoving, { initialProps: true });
    rerender(false);
    act(() => jest.advanceTimersByTime(FRAMES_MS));
    expect(result.current).toBe(true);

    finishSlide();
    expect(result.current).toBe(false);
  });

  it('lets go of the placeholder at once on a screen that stands still', () => {
    const { result, rerender } = renderHook(usePendingWhileMoving, { initialProps: true });
    rerender(false);

    expect(result.current).toBe(false);
  });

  it('never hides data that the screen already had when it started to slide', () => {
    slide();
    const { result, rerender } = renderHook(usePendingWhileMoving, { initialProps: false });
    expect(result.current).toBe(false);

    rerender(false);
    expect(result.current).toBe(false);
  });

  it('waits again when the next filter loads during a slide', () => {
    const { result, rerender } = renderHook(usePendingWhileMoving, { initialProps: false });
    rerender(true);
    slide();
    rerender(false);
    expect(result.current).toBe(true);

    finishSlide();
    expect(result.current).toBe(false);
  });
});
