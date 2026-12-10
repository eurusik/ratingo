import { act, render } from '@testing-library/react';
import { usePauseOffScreen } from './use-pause-off-screen';

type Report = (entries: Array<{ isIntersecting: boolean }>) => void;

let report: Report = () => {};

class ReportingObserver {
  constructor(callback: Report) {
    report = callback;
  }
  observe() {}
  disconnect() {}
}

function Glow() {
  const { frameRef, movingRef } = usePauseOffScreen<HTMLDivElement, HTMLSpanElement>(true);
  return (
    <div ref={frameRef}>
      <span ref={movingRef} data-testid="moving" />
    </div>
  );
}

function setHidden(hidden: boolean) {
  Object.defineProperty(document, 'hidden', { configurable: true, value: hidden });
  document.dispatchEvent(new Event('visibilitychange'));
}

describe('usePauseOffScreen', () => {
  const realObserver = globalThis.IntersectionObserver;

  beforeEach(() => {
    globalThis.IntersectionObserver = ReportingObserver as unknown as typeof IntersectionObserver;
  });

  afterEach(() => {
    globalThis.IntersectionObserver = realObserver;
    setHidden(false);
  });

  it('pauses while the hero is off screen or the tab is hidden', () => {
    const { getByTestId } = render(<Glow />);
    const moving = getByTestId('moving');
    expect(moving).not.toHaveAttribute('data-paused');

    act(() => report([{ isIntersecting: false }]));
    expect(moving).toHaveAttribute('data-paused');

    act(() => report([{ isIntersecting: true }]));
    expect(moving).not.toHaveAttribute('data-paused');

    act(() => setHidden(true));
    expect(moving).toHaveAttribute('data-paused');

    act(() => setHidden(false));
    expect(moving).not.toHaveAttribute('data-paused');
  });
});
